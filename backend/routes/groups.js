const express = require('express');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// Get all chat groups with member counts
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const [rows] = await executeQuery(
      `SELECT g.id, g.name, g.description, g.type, g.created_by, g.created_at,
              COUNT(m.id) as member_count
       FROM chat_groups g
       LEFT JOIN chat_group_members m ON g.id = m.group_id
       GROUP BY g.id, g.name, g.description, g.type, g.created_by, g.created_at
       ORDER BY g.created_at DESC`
    );
    const formatted = rows.map(g => ({
      id: g.id,
      name: g.name,
      description: g.description,
      type: g.type,
      createdBy: g.created_by,
      createdAt: g.created_at,
      memberCount: g.member_count
    }));
    res.json(formatted);
  } catch (error) {
    console.error('Groups fetch error:', error);
    next(error);
  }
});

// Create chat group
router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const { name, description, type } = req.body;
    const createdBy = req.user.id;

    const [result] = await executeQuery(
      'INSERT INTO chat_groups (name, description, type, created_by) VALUES (?, ?, ?, ?)',
      [name, description, type, createdBy]
    );

    // Auto-add creator as a member
    await executeQuery(
      'INSERT INTO chat_group_members (group_id, user_id) VALUES (?, ?)',
      [result.insertId, createdBy]
    );

    res.status(201).json({ id: result.insertId, message: 'Group created successfully' });
  } catch (error) {
    console.error('Create group error:', error);
    next(error);
  }
});

// Update chat group — only the creator can update
router.put('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { name, description, type } = req.body;

    const [group] = await executeQuery(
      'SELECT created_by FROM chat_groups WHERE id = ?',
      [id]
    );
    if (!group.length) {
      return res.status(404).json({ error: 'Group not found' });
    }
    if (group[0].created_by !== userId) {
      return res.status(403).json({ error: 'Only the group creator can update this group' });
    }

    await executeQuery(
      'UPDATE chat_groups SET name = ?, description = ?, type = ? WHERE id = ?',
      [name, description, type, id]
    );

    res.json({ message: 'Group updated successfully' });
  } catch (error) {
    console.error('Update group error:', error);
    next(error);
  }
});

// Delete chat group — only the creator can delete
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const [group] = await executeQuery(
      'SELECT created_by FROM chat_groups WHERE id = ?',
      [id]
    );
    if (!group.length) {
      return res.status(404).json({ error: 'Group not found' });
    }
    if (group[0].created_by !== userId) {
      return res.status(403).json({ error: 'Only the group creator can delete this group' });
    }

    await executeQuery('DELETE FROM chat_groups WHERE id = ?', [id]);
    res.json({ message: 'Group deleted successfully' });
  } catch (error) {
    console.error('Delete group error:', error);
    next(error);
  }
});

// Get members of a chat group — must be a member to view
router.get('/:id/members', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const [membership] = await executeQuery(
      'SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?',
      [id, userId]
    );
    if (!membership.length) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const [rows] = await executeQuery(
      `SELECT u.id, u.name, u.email
       FROM chat_group_members gm
       JOIN users u ON gm.user_id = u.id
       WHERE gm.group_id = ?`,
      [id]
    );
    res.json(rows);
  } catch (error) {
    console.error('Group members fetch error:', error);
    next(error);
  }
});

// Add member to chat group — only the creator can add members
router.post('/:id/members', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { userId: targetUserId } = req.body;

    if (!targetUserId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    // Verify requester is the group creator
    const [group] = await executeQuery(
      'SELECT created_by FROM chat_groups WHERE id = ?',
      [id]
    );
    if (!group.length) {
      return res.status(404).json({ error: 'Group not found' });
    }
    if (group[0].created_by !== userId) {
      return res.status(403).json({ error: 'Only the group creator can add members' });
    }

    // Verify target user exists
    const [targetUser] = await executeQuery(
      'SELECT id FROM users WHERE id = ?',
      [targetUserId]
    );
    if (!targetUser.length) {
      return res.status(404).json({ error: 'Target user not found' });
    }

    // Check if already a member
    const [existing] = await executeQuery(
      'SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?',
      [id, targetUserId]
    );
    if (existing.length) {
      return res.status(409).json({ error: 'User is already a member of this group' });
    }

    await executeQuery(
      'INSERT INTO chat_group_members (group_id, user_id) VALUES (?, ?)',
      [id, targetUserId]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`group-${id}`).emit('group-member-change', { groupId: id });
      io.to(`user:${targetUserId}`).emit('group-member-change', { groupId: id });
    }

    res.status(201).json({ message: 'Member added successfully' });
  } catch (error) {
    console.error('Add group member error:', error);
    next(error);
  }
});

// Remove member from chat group — only the creator can remove (and cannot remove themselves)
router.delete('/:id/members/:userId', authenticateToken, async (req, res, next) => {
  try {
    const { id, userId: targetUserId } = req.params;
    const requesterId = req.user.id;

    // Verify requester is the group creator
    const [group] = await executeQuery(
      'SELECT created_by FROM chat_groups WHERE id = ?',
      [id]
    );
    if (!group.length) {
      return res.status(404).json({ error: 'Group not found' });
    }
    if (group[0].created_by !== requesterId) {
      return res.status(403).json({ error: 'Only the group creator can remove members' });
    }
    if (Number(targetUserId) === requesterId) {
      return res.status(400).json({ error: 'Group creator cannot remove themselves' });
    }

    const [result] = await executeQuery(
      'DELETE FROM chat_group_members WHERE group_id = ? AND user_id = ?',
      [id, targetUserId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Member not found in this group' });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`group-${id}`).emit('group-member-change', { groupId: id });
      io.to(`user:${targetUserId}`).emit('group-member-change', { groupId: id });
    }

    res.json({ message: 'Member removed successfully' });
  } catch (error) {
    console.error('Delete group member error:', error);
    next(error);
  }
});

module.exports = router;
