const express = require('express');
const router = express.Router();
const { executeQuery, connectDB } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { emitConversationUpdate } = require('../utils/conversations');
const { resolveProfileImage } = require('../utils/images');
const { sendToUsers } = require('../services/pushService');
const { toUtcISOString } = require('../utils/timestamps');
const { sanitizeContent } = require('../utils/sanitize');

// Get messages between two users
router.get('/conversation/:contactId', authenticateToken, async (req, res, next) => {
  try {
    const userId = Number(req.user?.id);
    const contactId = Number(req.params?.contactId);
    let fetchLimit = parseInt(req.query.limit, 10);
    if (!Number.isInteger(fetchLimit) || fetchLimit <= 0) fetchLimit = 50;
    if (fetchLimit > 100) fetchLimit = 100;
    fetchLimit += 1;
    const limit = Number(fetchLimit); // ensure integer

    const query = `
      SELECT m.*, u.name as sender_name, u.profile_image AS sender_profileImage,
             rm.content AS reply_content, ru.name AS reply_sender_name, rm.sender_id AS reply_sender_id
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      LEFT JOIN messages rm ON rm.id = m.reply_to_id
      LEFT JOIN users ru ON ru.id = rm.sender_id
      WHERE (
        (m.sender_id = ? AND m.receiver_id = ?) OR
        (m.sender_id = ? AND m.receiver_id = ?)
      ) AND m.is_deleted = 0
      ORDER BY m.created_at DESC
      LIMIT ${limit}
    `;
    const params = [userId, contactId, contactId, userId];
    if (params.some(p => p === undefined || Number.isNaN(p))) {
      return res.status(400).json({ message: 'Invalid parameters' });
    }

    const [rows] = await executeQuery(query, params);

    // Mark messages as read
    const markReadQuery = `
      UPDATE messages
      SET is_read = 1
      WHERE sender_id = ? AND receiver_id = ? AND is_read = 0
    `;

    await executeQuery(markReadQuery, [contactId, userId]);

    const hasMore = rows.length === fetchLimit;
    const sliced = hasMore
      ? rows.slice(0, fetchLimit - 1)
      : rows;

    const reversed = sliced.reverse();

    // Batch-resolve profile images (deduplicated)
    const uniqueImages = [...new Set(reversed.map(m => m.sender_profileImage).filter(Boolean))];
    const resolvedImages = await Promise.all(uniqueImages.map(img => resolveProfileImage(img)));
    const imageMap = Object.fromEntries(uniqueImages.map((img, i) => [img, resolvedImages[i]]));

    const formatted = reversed.map(m => ({
      ...m,
      created_at: toUtcISOString(m.created_at),
      delivered_at: toUtcISOString(m.delivered_at),
      edited_at: toUtcISOString(m.edited_at),
      sender_profileImage: m.sender_profileImage ? imageMap[m.sender_profileImage] : null,
      attachments: m.attachments ? JSON.parse(m.attachments) : [],
      replyTo: m.reply_to_id ? {
        id: m.reply_to_id.toString(),
        content: (m.reply_content || '').slice(0, 100),
        senderName: m.reply_sender_name || '',
        senderId: m.reply_sender_id ?? null
      } : null
    }));

    // Batch-load reactions
    if (formatted.length > 0) {
      const msgIds = formatted.map(m => Number(m.id));
      const placeholders = msgIds.map(() => '?').join(',');
      const [reactionRows] = await executeQuery(
        `SELECT message_id, emoji, COUNT(*) AS count,
                MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS reacted
         FROM message_reactions
         WHERE message_type = 'direct' AND message_id IN (${placeholders})
         GROUP BY message_id, emoji`,
        [userId, ...msgIds]
      );
      const reactionMap = {};
      for (const r of reactionRows) {
        const id = r.message_id.toString();
        if (!reactionMap[id]) reactionMap[id] = [];
        reactionMap[id].push({ emoji: r.emoji, count: Number(r.count), reacted: !!r.reacted });
      }
      for (const msg of formatted) {
        msg.reactions = reactionMap[msg.id?.toString()] || [];
      }
    }

    res.json({
      messages: formatted,
      nextCursor: hasMore ? formatted[0]?.created_at : null,
      hasMore
    });

  } catch (error) {
    console.error('Messages fetch error:', error);
    next(error);
  }
});

// Send a message (with transaction)
router.post('/send', authenticateToken, async (req, res, next) => {
  const pool = await connectDB();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const senderId = req.user.id;
    const {
      receiverId,
      content,
      messageType = 'text',
      attachments = [],
      replyToId = null,
    } = req.body;

    if (content && content.length > 5000) {
      conn.release();
      return res.status(400).json({ message: 'Message too long (max 5000 characters)' });
    }

    if (!receiverId || (!content?.trim() && attachments.length === 0)) {
      conn.release();
      return res
        .status(400)
        .json({ message: 'Receiver ID or content/attachments required' });
    }

    const sanitizedContent = sanitizeContent(content);

    const finalMessageType =
      attachments.length > 0 && !sanitizedContent?.trim() ? 'attachment' : messageType;

    const [insertResult] = await conn.query(
      'INSERT INTO messages (sender_id, receiver_id, content, message_type, attachments, reply_to_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, UTC_TIMESTAMP())',
      [
        senderId,
        receiverId,
        sanitizedContent,
        finalMessageType,
        JSON.stringify(attachments),
        replyToId,
      ]
    );

    // Update conversation state for sender (mark as read)
    const convUpdate = `
      INSERT INTO conversation_users (user_id, conversation_type, conversation_id, last_read_at, pinned)
      VALUES (?, 'direct', ?, UTC_TIMESTAMP(), 0)
      ON DUPLICATE KEY UPDATE last_read_at=UTC_TIMESTAMP();
    `;
    await conn.query(convUpdate, [senderId, receiverId]);

    await conn.commit();

    const [rows] = await executeQuery(
      `SELECT m.*, u.name AS sender_name, u.profile_image AS sender_profileImage,
              rm.content AS reply_content, ru.name AS reply_sender_name, rm.sender_id AS reply_sender_id
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN messages rm ON rm.id = m.reply_to_id
       LEFT JOIN users ru ON ru.id = rm.sender_id
       WHERE m.id = ?`,
      [insertResult.insertId]
    );

    if (!rows[0]) {
      return res.status(500).json({ message: 'Failed to save message' });
    }

    const row = rows[0];
    const savedMessage = {
      ...row,
      attachments: row.attachments ? JSON.parse(row.attachments) : [],
      replyTo: row.reply_to_id ? {
        id: row.reply_to_id.toString(),
        content: (row.reply_content || '').slice(0, 100),
        senderName: row.reply_sender_name || ''
      } : null
    };
    savedMessage.created_at = toUtcISOString(savedMessage.created_at);
    savedMessage.delivered_at = toUtcISOString(savedMessage.delivered_at);
    savedMessage.edited_at = toUtcISOString(savedMessage.edited_at);
    savedMessage.sender_profileImage = await resolveProfileImage(savedMessage.sender_profileImage);
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${receiverId}`).emit('private-message', savedMessage);
      io.to(`user:${senderId}`).emit('private-message', savedMessage);
    }

    const notificationBody =
      savedMessage.content?.trim() ||
      (savedMessage.attachments.length ? 'Sent an attachment' : '');
    sendToUsers([receiverId], {
      title: savedMessage.sender_name,
      body: notificationBody,
      data: { chatType: 'direct', userId: senderId }
    }).catch(console.error);

    await emitConversationUpdate(io, senderId, 'direct', receiverId);
    await emitConversationUpdate(io, receiverId, 'direct', senderId);

    res.setHeader('Content-Type', 'application/json');
    return res.status(201).json(savedMessage);

  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error('Send message error:', error);
    res.status(500).json({ message: 'Failed to send message' });
  } finally {
    conn.release();
  }
});

// Mark messages as read
router.put('/mark-read/:contactId', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { contactId } = req.params;

    const [updated] = await executeQuery(
      'SELECT id, sender_id FROM messages WHERE sender_id = ? AND receiver_id = ? AND is_read = 0',
      [contactId, userId]
    );

    await executeQuery(
      'UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0',
      [contactId, userId]
    );

    const convUpdate = `
      INSERT INTO conversation_users (user_id, conversation_type, conversation_id, last_read_at, pinned)
      VALUES (?, 'direct', ?, UTC_TIMESTAMP(), 0)
      ON DUPLICATE KEY UPDATE last_read_at=UTC_TIMESTAMP();
    `;
    await executeQuery(convUpdate, [userId, contactId]);

    const io = req.app.get('io');
    await emitConversationUpdate(io, userId, 'direct', contactId);

    if (io && updated.length) {
      updated.forEach(({ id, sender_id }) => {
        io.to(`user:${sender_id}`).emit('message-read', { messageId: id });
        io.to(`user:${userId}`).emit('message-read', { messageId: id });
      });
    }

    res.json({ message: 'Messages marked as read' });

  } catch (error) {
    console.error('Mark messages read error:', error);
    next(error);
  }
});

// Edit a message — preserve read/delivery status
router.put('/:messageId', authenticateToken, async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const { content } = req.body;
    const userId = req.user.id;
    const sanitizedContent = sanitizeContent(content);
    await executeQuery(
      'UPDATE messages SET content = ?, edited_at = UTC_TIMESTAMP() WHERE id = ? AND sender_id = ? AND is_deleted = 0',
      [sanitizedContent, messageId, userId]
    );
    const [updatedRows] = await executeQuery(
      'SELECT id, sender_id, receiver_id, content, message_type, attachments, is_read, delivered_at, created_at, edited_at FROM messages WHERE id = ? AND is_deleted = 0',
      [messageId]
    );
    if (!updatedRows.length) return res.status(404).json({ message: 'Message not found or unauthorized' });

    const updatedMessage = {
      ...updatedRows[0],
      attachments: updatedRows[0].attachments ? JSON.parse(updatedRows[0].attachments) : [],
    };

    updatedMessage.created_at = toUtcISOString(updatedMessage.created_at);
    updatedMessage.delivered_at = toUtcISOString(updatedMessage.delivered_at);
    updatedMessage.edited_at = toUtcISOString(updatedMessage.edited_at);

    const io = req.app.get('io');
    if (io) {
      io.to(`user:${updatedMessage.receiver_id}`).emit('private-message-edit', updatedMessage);
      io.to(`user:${updatedMessage.sender_id}`).emit('private-message-edit', updatedMessage);
    }

    res.json(updatedMessage);
  } catch (err) {
    next(err);
  }
});

// Delete a message (soft delete + socket emit)
router.delete('/:messageId', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { messageId } = req.params;

    // Fetch the message first so we can emit to the other party
    const [msgRows] = await executeQuery(
      'SELECT id, sender_id, receiver_id FROM messages WHERE id = ? AND sender_id = ? AND is_deleted = 0',
      [messageId, userId]
    );

    if (!msgRows.length) {
      return res.status(404).json({ message: 'Message not found or unauthorized' });
    }

    // Soft delete
    await executeQuery(
      'UPDATE messages SET is_deleted = 1 WHERE id = ? AND sender_id = ?',
      [messageId, userId]
    );

    const { sender_id, receiver_id } = msgRows[0];

    // Emit socket event so the other user's UI updates in real-time
    const io = req.app.get('io');
    if (io) {
      const deletePayload = { messageId: Number(messageId) };
      io.to(`user:${sender_id}`).emit('private-message-delete', deletePayload);
      io.to(`user:${receiver_id}`).emit('private-message-delete', deletePayload);
    }

    // Update conversation summaries for both users
    await emitConversationUpdate(io, sender_id, 'direct', receiver_id);
    await emitConversationUpdate(io, receiver_id, 'direct', sender_id);

    res.json({ message: 'Message deleted successfully' });

  } catch (error) {
    console.error('Delete message error:', error);
    next(error);
  }
});

// Search messages across DMs and groups
router.get('/search', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { q } = req.query;
    if (!q || typeof q !== 'string' || !q.trim()) {
      return res.json({ results: [] });
    }
    const term = `%${q.trim()}%`;
    let limit = parseInt(req.query.limit, 10);
    if (!Number.isInteger(limit) || limit <= 0) limit = 30;
    if (limit > 100) limit = 100;

    const query = `
      SELECT * FROM (
        SELECT 'direct' AS type, m.id, m.content, m.created_at AS timestamp,
               m.sender_id, u.name AS sender_name,
               CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END AS conversation_id,
               NULL AS group_id, NULL AS group_name
        FROM messages m
        JOIN users u ON u.id = m.sender_id
        WHERE (m.sender_id = ? OR m.receiver_id = ?) AND m.is_deleted = 0
          AND m.content LIKE ?

        UNION ALL

        SELECT 'group' AS type, cm.id, cm.content, cm.timestamp,
               cm.sender_id, u.name AS sender_name,
               NULL AS conversation_id,
               cm.group_id, g.name AS group_name
        FROM chat_messages cm
        JOIN users u ON u.id = cm.sender_id
        JOIN chat_group_members gm ON gm.group_id = cm.group_id AND gm.user_id = ?
        JOIN chat_groups g ON g.id = cm.group_id
        WHERE cm.is_deleted = 0 AND cm.content LIKE ?
      ) AS search_results
      ORDER BY timestamp DESC
      LIMIT ?
    `;

    const [rows] = await executeQuery(query, [
      userId, userId, userId, term,
      userId, term,
      limit
    ]);

    const results = rows.map(r => ({
      ...r,
      id: r.id.toString(),
      timestamp: toUtcISOString(r.timestamp),
    }));

    res.json({ results });
  } catch (error) {
    console.error('Message search error:', error);
    next(error);
  }
});

// Toggle reaction on a direct message
router.post('/:messageId/reactions', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { messageId } = req.params;
    const { emoji } = req.body;
    if (!emoji || typeof emoji !== 'string') {
      return res.status(400).json({ message: 'Emoji required' });
    }

    // Verify the user is a participant of this message
    const [msgRows] = await executeQuery(
      'SELECT sender_id, receiver_id FROM messages WHERE id = ? AND is_deleted = 0',
      [messageId]
    );
    if (!msgRows.length || (msgRows[0].sender_id !== userId && msgRows[0].receiver_id !== userId)) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Toggle: if exists, remove; otherwise, add
    const [existing] = await executeQuery(
      'SELECT id FROM message_reactions WHERE message_type = ? AND message_id = ? AND user_id = ? AND emoji = ?',
      ['direct', messageId, userId, emoji]
    );

    let action;
    if (existing.length) {
      await executeQuery('DELETE FROM message_reactions WHERE id = ?', [existing[0].id]);
      action = 'removed';
    } else {
      await executeQuery(
        'INSERT INTO message_reactions (message_type, message_id, user_id, emoji) VALUES (?, ?, ?, ?)',
        ['direct', messageId, userId, emoji]
      );
      action = 'added';
    }

    // Fetch updated reactions for this message
    const [reactions] = await executeQuery(
      `SELECT emoji, COUNT(*) AS count,
              MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS reacted
       FROM message_reactions
       WHERE message_type = 'direct' AND message_id = ?
       GROUP BY emoji`,
      [userId, messageId]
    );

    const payload = {
      messageId: messageId.toString(),
      messageType: 'direct',
      reactions: reactions.map(r => ({ emoji: r.emoji, count: Number(r.count), reacted: !!r.reacted })),
      action,
      emoji,
      userId,
    };

    const io = req.app.get('io');
    if (io) {
      const { sender_id, receiver_id } = msgRows[0];
      io.to(`user:${sender_id}`).emit('message-reaction', payload);
      io.to(`user:${receiver_id}`).emit('message-reaction', payload);
    }

    res.json(payload);
  } catch (error) {
    console.error('Reaction toggle error:', error);
    next(error);
  }
});

module.exports = router;
