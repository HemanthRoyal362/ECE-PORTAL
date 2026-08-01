const express = require('express');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { sendToUsers } = require('../services/pushService');
const { sanitizeContent } = require('../utils/sanitize');
const router = express.Router();

function normalizeFlagValue(value, fallback = 0) {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return value > 0 ? 1 : 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'active'].includes(normalized)) return 1;
    if (['false', '0', 'no', 'inactive'].includes(normalized)) return 0;
  }
  return fallback;
}

// Get announcements
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const [rows] = await executeQuery(`
      SELECT a.*, u.name as author_name
      FROM announcements a
      LEFT JOIN users u ON a.author_id = u.id
      WHERE a.is_active = 1
      ORDER BY a.created_at DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error('Announcements fetch error:', error);
    next(error);
  }
});

// Create announcement
router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    if (!['admin', 'hod', 'professor', 'alumni'].includes(role)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { title, content, targetRole, targetSection, targetYear, priority } = req.body;
    const effectiveTargetRole = role === 'alumni' ? 'alumni' : targetRole;
    const effectiveTargetSection = role === 'alumni' ? null : targetSection;
    const effectiveTargetYear = role === 'alumni' ? null : targetYear;

    const authorName = (req.user && req.user.name ? req.user.name : 'ECE Portal').trim();
    const sanitizedTitle = (title || '')
      .replace(/<[^>]+>/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .trim();
    const messageBody = sanitizedTitle
      ? `${authorName}: ${sanitizedTitle}`
      : authorName;

    const safeTitle = sanitizeContent(title);
    const safeContent = sanitizeContent(content);

    const [result] = await executeQuery(
      'INSERT INTO announcements (title, content, author_id, target_role, target_section, target_year, priority) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [safeTitle, safeContent, req.user.id, effectiveTargetRole, effectiveTargetSection, effectiveTargetYear, priority]
    );

    const newId = result.insertId;

    // Determine recipients based on targeting parameters
    const conditions = [];
    const params = [];
    if (effectiveTargetRole) {
      conditions.push('role = ?');
      params.push(effectiveTargetRole);
    }
    if (effectiveTargetYear) {
      conditions.push('year = ?');
      params.push(effectiveTargetYear);
    }
    if (effectiveTargetSection) {
      conditions.push('section = ?');
      params.push(effectiveTargetSection);
    }

    const usersQuery = `SELECT id FROM users${conditions.length ? ' WHERE ' + conditions.join(' AND ') : ''}`;
    const [recipients] = await executeQuery(usersQuery, params);

    const notificationPromises = recipients.map((user) =>
      executeQuery(
        'INSERT INTO notifications (title, message, type, user_id, data) VALUES (?, ?, ?, ?, ?)',
        [authorName, messageBody, 'info', user.id, JSON.stringify({ announcementId: newId })]
      )
    );
    await Promise.all(notificationPromises);

    sendToUsers(
      recipients.map((u) => u.id),
      { title: authorName, body: messageBody, data: { announcementId: newId } }
    ).catch((err) => console.error('Push notification error:', err));

    res.status(201).json({ id: newId, message: 'Announcement created successfully' });
  } catch (error) {
    console.error('Create announcement error:', error);
    next(error);
  }
});

// Update announcement
router.put('/:id', authenticateToken, async (req, res, next) => {
  try {
    if (!['admin', 'hod', 'professor'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { title, content, priority, targetRole, targetSection, targetYear, isActive } = req.body;
    const fields = [];
    const params = [];

    if (title !== undefined) {
      fields.push('title = ?');
      params.push(sanitizeContent(title));
    }
    if (content !== undefined) {
      fields.push('content = ?');
      params.push(sanitizeContent(content));
    }
    if (priority !== undefined) {
      fields.push('priority = ?');
      params.push(priority);
    }
    if (targetRole !== undefined) {
      fields.push('target_role = ?');
      params.push(targetRole);
    }
    if (targetSection !== undefined) {
      fields.push('target_section = ?');
      params.push(targetSection);
    }
    if (targetYear !== undefined) {
      fields.push('target_year = ?');
      params.push(targetYear);
    }
    if (isActive !== undefined) {
      fields.push('is_active = ?');
      params.push(normalizeFlagValue(isActive, 1));
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No fields provided for update' });
    }

    params.push(req.params.id);
    await executeQuery(`UPDATE announcements SET ${fields.join(', ')} WHERE id = ?`, params);

    res.json({ message: 'Announcement updated successfully' });
  } catch (error) {
    console.error('Update announcement error:', error);
    next(error);
  }
});

// Deactivate announcement
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    if (!['admin', 'hod', 'professor'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await executeQuery('UPDATE announcements SET is_active = 0 WHERE id = ?', [req.params.id]);

    res.json({ message: 'Announcement deactivated successfully' });
  } catch (error) {
    console.error('Delete announcement error:', error);
    next(error);
  }
});

module.exports = router;
