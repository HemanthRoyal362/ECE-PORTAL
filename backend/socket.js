const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { executeQuery } = require('./config/database');
const { createOriginPolicy, normalizeOrigin } = require('./config/originPolicy');

/**
 * Presence adapter — tracks online users.
 * Default: in-memory Map (single process).
 * For multi-server: replace with a Redis-backed adapter by setting
 *   REDIS_URL in env and swapping this with createRedisPresence().
 */
function createMemoryPresence() {
  const counts = new Map();
  return {
    async addConnection(userId) {
      const prev = counts.get(userId) || 0;
      counts.set(userId, prev + 1);
      return prev === 0; // true = first connection (went online)
    },
    async removeConnection(userId) {
      const current = counts.get(userId) || 0;
      if (current <= 1) {
        counts.delete(userId);
        return true; // true = last connection gone (went offline)
      }
      counts.set(userId, current - 1);
      return false;
    },
  };
}

function setupSocket(server) {
  const originPolicy = createOriginPolicy(process.env);
  const isAllowedSocketOrigin = (origin) => {
    const requestOrigin = normalizeOrigin(origin);
    if (!requestOrigin) {
      return true;
    }

    return originPolicy.isAllowedOrigin(requestOrigin);
  };

  const io = new Server(server, {
    cors: {
      origin(origin, callback) {
        callback(null, isAllowedSocketOrigin(origin));
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
    allowRequest(req, callback) {
      const allowed = isAllowedSocketOrigin(req.headers.origin);
      callback(allowed ? null : 'Not allowed by CORS', allowed);
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Authentication error'));
    }
    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
      if (err) {
        return next(new Error('Authentication error'));
      }
      socket.user = user;
      next();
    });
  });

  const presence = createMemoryPresence();
  const MAX_RATE_LIMIT_ENTRIES = 10000;

  // Per-socket rate limiting for message events
  function createRateLimiter(maxPerWindow, windowMs) {
    const buckets = new Map();
    const cleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [socketId, bucket] of buckets.entries()) {
        if (now - bucket.lastActivity > windowMs) {
          buckets.delete(socketId);
        }
      }
      if (buckets.size > MAX_RATE_LIMIT_ENTRIES) {
        console.warn(`[Socket] Rate limit buckets exceeded max entries (${buckets.size}); clearing all.`);
        buckets.clear();
      }
    }, 60 * 1000);

    if (cleanupInterval.unref) {
      cleanupInterval.unref();
    }

    return {
      check(socketId) {
        const now = Date.now();
        let bucket = buckets.get(socketId);
        if (!bucket || now - bucket.start > windowMs) {
          bucket = { start: now, count: 0, lastActivity: now };
          buckets.set(socketId, bucket);
        }
        bucket.count++;
        bucket.lastActivity = now;
        return bucket.count > maxPerWindow;
      },
      cleanup(socketId) {
        buckets.delete(socketId);
      },
    };
  }

  // 30 messages per 10 seconds per socket
  const messageRateLimit = createRateLimiter(30, 10000);
  // 10 typing events per 5 seconds per socket
  const typingRateLimit = createRateLimiter(10, 5000);

  io.on('connection', async (socket) => {
    const userId = socket.user.id;
    socket.join(`user:${userId}`);

    const wentOnline = await presence.addConnection(userId);
    if (wentOnline) {
      io.emit('user_online', userId);
    }

    socket.on('join-room', async (room) => {
      if (!room || typeof room !== 'string') return;

      // Only allow joining group rooms with membership verification
      const groupMatch = room.match(/^group-(\d+)$/);
      if (!groupMatch) return;

      const groupId = groupMatch[1];
      try {
        const [membership] = await executeQuery(
          'SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?',
          [groupId, userId]
        );
        if (membership.length > 0) {
          socket.join(room);
        }
      } catch (err) {
        console.error('join-room membership check error:', err);
      }
    });

    socket.on('leave-room', (room) => {
      if (room && typeof room === 'string') {
        socket.leave(room);
      }
    });

    socket.on('chat-message', ({ room, message }) => {
      if (!room || !message) return;
      if (messageRateLimit.check(socket.id)) return;
      // Only emit if socket is actually in the room
      if (socket.rooms.has(room)) {
        io.to(room).emit('chat-message', message);
      }
    });

    socket.on('private-message', ({ to, message }) => {
      if (!to || !message) return;
      if (!Number.isFinite(Number(to)) || Number(to) === userId) return;
      if (messageRateLimit.check(socket.id)) return;
      io.to(`user:${to}`).emit('private-message', message);
    });

    socket.on('typing', ({ to, room }) => {
      if (typingRateLimit.check(socket.id)) return;
      if (to) {
        if (!Number.isFinite(Number(to))) return;
        io.to(`user:${to}`).emit('typing', { from: userId });
      } else if (room && socket.rooms.has(room)) {
        socket.to(room).emit('typing', { from: userId });
      }
    });

    socket.on('stop_typing', ({ to, room }) => {
      if (to) {
        if (!Number.isFinite(Number(to))) return;
        io.to(`user:${to}`).emit('stop_typing', { from: userId });
      } else if (room && socket.rooms.has(room)) {
        socket.to(room).emit('stop_typing', { from: userId });
      }
    });

    socket.on('message-delivered', async ({ messageId }) => {
      try {
        const updateSql = `UPDATE messages
      SET delivered_at = IFNULL(delivered_at, UTC_TIMESTAMP())
      WHERE id = ? AND receiver_id = ?`;
        const [result] = await executeQuery(updateSql, [messageId, userId]);

        if (result.affectedRows) {
          const [rows] = await executeQuery(
            'SELECT sender_id, receiver_id FROM messages WHERE id = ?',
            [messageId]
          );
          rows.forEach(({ sender_id, receiver_id }) => {
            io.to(`user:${sender_id}`).emit('message-delivered', { messageId });
            io.to(`user:${receiver_id}`).emit('message-delivered', { messageId });
          });
        }
      } catch (err) {
        console.error('message-delivered error:', err);
      }
    });

    socket.on('message-read', async ({ messageId }) => {
      try {
        const query = `
          SELECT sender_id, receiver_id FROM messages WHERE id = ? AND (sender_id = ? OR receiver_id = ?);
        `;
        const [rows] = await executeQuery(query, [messageId, userId, userId]);
        rows.forEach(r => {
          io.to(`user:${r.sender_id}`).emit('message-read', { messageId });
          io.to(`user:${r.receiver_id}`).emit('message-read', { messageId });
        });
      } catch (err) {
        console.error('message-read error:', err);
      }
    });

    socket.on('disconnect', async () => {
      messageRateLimit.cleanup(socket.id);
      typingRateLimit.cleanup(socket.id);
      const wentOffline = await presence.removeConnection(userId);
      if (wentOffline) {
        io.emit('user_offline', userId);
      }
    });
  });

  return io;
}

module.exports = { setupSocket, createMemoryPresence };
