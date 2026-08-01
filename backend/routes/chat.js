const express = require('express');
const { executeQuery, connectDB } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { emitConversationUpdate } = require('../utils/conversations');
const { sendToUsers } = require('../services/pushService');
const { toUtcISOString } = require('../utils/timestamps');
const { sanitizeContent } = require('../utils/sanitize');

const router = express.Router();

// Get messages for a specific chat group
router.get('/groups/:groupId/messages', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const groupId = Number(req.params.groupId);
    let limit = parseInt(req.query.limit, 10);
    if (!Number.isInteger(limit) || limit <= 0) limit = 50;
    if (limit > 100) limit = 100;
    const { before } = req.query;

    const params = [userId, groupId];
    if (params.some(v => v === undefined || Number.isNaN(v))) {
      return res.status(400).json({ message: 'Invalid parameters' });
    }

    if (before) {
      params.push(before);
    }

    const requestedLimit = limit;
    limit += 1;

    const query = `
      SELECT cm.id, cm.group_id, cm.sender_id, cm.content, cm.timestamp, cm.attachments,
             u.name as sender_name, u.role as sender_role, u.profile_image AS sender_profileImage,
             cm.reply_to_id,
             rm.content AS reply_content, ru.name AS reply_sender_name, rm.sender_id AS reply_sender_id
      FROM chat_messages cm
      JOIN chat_group_members gm ON gm.group_id = cm.group_id AND gm.user_id = ?
      JOIN users u ON cm.sender_id = u.id
      LEFT JOIN chat_messages rm ON rm.id = cm.reply_to_id
      LEFT JOIN users ru ON ru.id = rm.sender_id
      WHERE cm.group_id = ? AND cm.is_deleted = 0 ${before ? 'AND cm.timestamp < ?' : ''}
      ORDER BY cm.timestamp DESC
      LIMIT ${limit}
    `;

    const [rows] = await executeQuery(query, params);

    const hasMore = rows.length === limit;
    const sliced = hasMore ? rows.slice(0, requestedLimit) : rows;

    const formatted = sliced
      .map(msg => ({
        id: msg.id.toString(),
        senderId: Number(msg.sender_id),
        senderName: msg.sender_name,
        senderRole: msg.sender_role,
        sender_profileImage: msg.sender_profileImage,
        content: msg.content,
        timestamp: toUtcISOString(msg.timestamp),
        groupId: msg.group_id.toString(),
        attachments: msg.attachments ? JSON.parse(msg.attachments) : [],
        replyTo: msg.reply_to_id ? {
          id: msg.reply_to_id.toString(),
          content: (msg.reply_content || '').slice(0, 100),
          senderName: msg.reply_sender_name || '',
          senderId: msg.reply_sender_id ?? null
        } : null
      }))
      .reverse();

    // Batch-load reactions for these messages
    if (formatted.length > 0) {
      const msgIds = formatted.map(m => Number(m.id));
      const placeholders = msgIds.map(() => '?').join(',');
      const [reactionRows] = await executeQuery(
        `SELECT message_id, emoji, COUNT(*) AS count,
                MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS reacted
         FROM message_reactions
         WHERE message_type = 'group' AND message_id IN (${placeholders})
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
        msg.reactions = reactionMap[msg.id] || [];
      }
    }

    res.json({
      messages: formatted,
      nextCursor: hasMore ? formatted[0]?.timestamp : null,
      hasMore
    });
  } catch (error) {
    console.error('Group messages fetch error:', error);
    next(error);
  }
});

// Send message to a specific chat group (with transaction)
router.post('/groups/:groupId/messages', authenticateToken, async (req, res, next) => {
  const { groupId } = req.params;
  const { content, attachments = [], replyToId = null } = req.body;
  const userId = req.user.id;

  if (content && content.length > 5000) {
    return res.status(400).json({ error: 'Message too long (max 5000 characters)' });
  }

  if ((!content || !content.trim()) && attachments.length === 0) {
    return res.status(400).json({ error: 'Message content or attachments required' });
  }
  const sanitizedContent = sanitizeContent(content?.trim() ?? '');

  const pool = await connectDB();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Verify membership in the group
    const [membership] = await conn.query(
      'SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?',
      [groupId, userId]
    );

    if (membership.length === 0) {
      await conn.rollback();
      conn.release();
      return res.status(403).json({ error: 'User is not a member of this group' });
    }

    const [insertResult] = await conn.query(
      'INSERT INTO chat_messages (group_id, sender_id, content, attachments, reply_to_id, timestamp) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())',
      [groupId, userId, sanitizedContent, JSON.stringify(attachments), replyToId]
    );

    // Update sender's read timestamp
    const convUpdate = `
      INSERT INTO conversation_users (user_id, conversation_type, conversation_id, last_read_at, pinned)
      VALUES (?, 'group', ?, UTC_TIMESTAMP(), 0)
      ON DUPLICATE KEY UPDATE last_read_at=UTC_TIMESTAMP();
    `;
    await conn.query(convUpdate, [userId, groupId]);

    await conn.commit();

    const [rows] = await executeQuery(
      `SELECT cm.id, cm.group_id, cm.sender_id, cm.content, cm.timestamp, cm.attachments,
              u.name AS sender_name, u.role AS sender_role, u.profile_image AS sender_profileImage,
              cm.reply_to_id, rm.content AS reply_content, ru.name AS reply_sender_name
       FROM chat_messages cm
       JOIN users u ON u.id = cm.sender_id
       LEFT JOIN chat_messages rm ON rm.id = cm.reply_to_id
       LEFT JOIN users ru ON ru.id = rm.sender_id
       WHERE cm.id = ?`,
      [insertResult.insertId]
    );

    if (!rows || rows.length === 0) {
      return res.status(500).json({ error: 'Failed to create message' });
    }

    const row = rows[0];
    const formatted = {
      ...row,
      id: row.id.toString(),
      senderId: Number(row.sender_id),
      groupId: row.group_id.toString(),
      attachments: row.attachments ? JSON.parse(row.attachments) : [],
      replyTo: row.reply_to_id ? {
        id: row.reply_to_id.toString(),
        content: (row.reply_content || '').slice(0, 100),
        senderName: row.reply_sender_name || ''
      } : null
    };
    formatted.timestamp = toUtcISOString(formatted.timestamp);

    const io = req.app.get('io');
    if (io) {
      io.to(`group-${groupId}`).emit('chat-message', formatted);
    }

    const [members] = await executeQuery(
      `SELECT gm.user_id, g.name AS group_name
         FROM chat_group_members gm
         JOIN chat_groups g ON gm.group_id = g.id
         WHERE gm.group_id = ?`,
      [groupId]
    );

    sendToUsers(
      members.filter(m => m.user_id !== userId).map(m => m.user_id),
      {
        title: formatted.sender_name,
        body: formatted.content,
        data: { chatType: 'group', groupId, groupName: members[0]?.group_name }
      }
    ).catch(console.error);

    if (io) {
      for (const member of members) {
        await emitConversationUpdate(io, member.user_id, 'group', groupId);
      }
    }

    res.status(201).json(formatted);
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error('Group message send error:', error);
    next(error);
  } finally {
    conn.release();
  }
});

router.put('/groups/:groupId/messages/:messageId',
  authenticateToken, async (req, res, next) => {
    try {
      const { groupId, messageId } = req.params;
      const { content } = req.body;
      const userId = req.user.id;

      // Verify current group membership
      const [membership] = await executeQuery(
        'SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?',
        [groupId, userId]
      );
      if (!membership.length) {
        return res.status(403).json({ message: 'You are not a member of this group' });
      }

      const sanitizedContent = sanitizeContent(content);
      // Ensure sender owns the message
      const [updateResult] = await executeQuery(
        'UPDATE chat_messages SET content = ?, edited_at = UTC_TIMESTAMP() WHERE id = ? AND group_id = ? AND sender_id = ? AND is_deleted = 0',
        [sanitizedContent, messageId, groupId, userId]
      );
      if (!updateResult.affectedRows) {
        return res.status(404).json({ message: 'Message not found or unauthorized' });
      }
      const [rows] = await executeQuery(
        'SELECT id, group_id, sender_id, content, timestamp, attachments FROM chat_messages WHERE id = ?',
        [messageId]
      );
      if (!rows.length) return res.status(404).json({ message: 'Message not found or unauthorized' });
      const updated = { ...rows[0], attachments: JSON.parse(rows[0].attachments || '[]') };
      updated.timestamp = toUtcISOString(updated.timestamp);
      req.app.get('io')?.to(`group-${groupId}`).emit('chat-message-edit', updated);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/groups/:groupId/messages/:messageId',
  authenticateToken, async (req, res, next) => {
    try {
      const { groupId, messageId } = req.params;
      const userId = req.user.id;

      // Verify the user is a member of the group
      const [membership] = await executeQuery(
        'SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?',
        [groupId, userId]
      );
      if (!membership.length) {
        return res.status(404).json({ message: 'Message not found or unauthorized' });
      }

      // Mark the message as deleted if the user is the original sender
      const delQuery = `
        UPDATE chat_messages
        SET is_deleted = 1
        WHERE id = ? AND group_id = ? AND sender_id = ? AND is_deleted = 0;
      `;
      const [delResult] = await executeQuery(delQuery, [messageId, groupId, userId]);
      if (!delResult.affectedRows) {
        return res.status(404).json({ message: 'Message not found or unauthorized' });
      }

      req.app.get('io')?.to(`group-${groupId}`).emit('chat-message-delete', {
        id: messageId,
        groupId
      });

      res.json({ message: 'Message deleted successfully' });
    } catch (err) {
      next(err);
    }
  }
);

// Toggle reaction on a group message
router.post('/groups/:groupId/messages/:messageId/reactions', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { groupId, messageId } = req.params;
    const { emoji } = req.body;
    if (!emoji || typeof emoji !== 'string') {
      return res.status(400).json({ message: 'Emoji required' });
    }

    // Verify membership
    const [membership] = await executeQuery(
      'SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?',
      [groupId, userId]
    );
    if (!membership.length) {
      return res.status(403).json({ message: 'Not a member of this group' });
    }

    // Toggle
    const [existing] = await executeQuery(
      'SELECT id FROM message_reactions WHERE message_type = ? AND message_id = ? AND user_id = ? AND emoji = ?',
      ['group', messageId, userId, emoji]
    );

    let action;
    if (existing.length) {
      await executeQuery('DELETE FROM message_reactions WHERE id = ?', [existing[0].id]);
      action = 'removed';
    } else {
      await executeQuery(
        'INSERT INTO message_reactions (message_type, message_id, user_id, emoji) VALUES (?, ?, ?, ?)',
        ['group', messageId, userId, emoji]
      );
      action = 'added';
    }

    // Fetch updated reactions — we need to return "reacted" per the requesting user
    const [reactions] = await executeQuery(
      `SELECT emoji, COUNT(*) AS count,
              MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS reacted
       FROM message_reactions
       WHERE message_type = 'group' AND message_id = ?
       GROUP BY emoji`,
      [userId, messageId]
    );

    const payload = {
      messageId: messageId.toString(),
      messageType: 'group',
      groupId,
      reactions: reactions.map(r => ({ emoji: r.emoji, count: Number(r.count), reacted: !!r.reacted })),
      action,
      emoji,
      userId,
    };

    const io = req.app.get('io');
    if (io) {
      io.to(`group-${groupId}`).emit('message-reaction', payload);
    }

    res.json(payload);
  } catch (error) {
    console.error('Group reaction toggle error:', error);
    next(error);
  }
});

// Mark group messages as read
router.put('/groups/:groupId/mark-read', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { groupId } = req.params;

    const query = `
      INSERT INTO conversation_users (user_id, conversation_type, conversation_id, last_read_at, pinned)
      VALUES (?, 'group', ?, UTC_TIMESTAMP(), 0)
      ON DUPLICATE KEY UPDATE last_read_at=UTC_TIMESTAMP();
    `;
    await executeQuery(query, [userId, groupId]);

    await emitConversationUpdate(req.app.get('io'), userId, 'group', groupId);

    res.json({ message: 'Group messages marked as read' });
  } catch (error) {
    console.error('Group mark-read error:', error);
    next(error);
  }
});

module.exports = router;

