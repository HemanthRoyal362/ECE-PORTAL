-- Add missing indexes for chat performance
-- These speed up: conversation list unread counts, group member lookups, message sorting

CREATE INDEX IF NOT EXISTS idx_cgm_user ON chat_group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_cm_sender ON chat_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_cm_group_ts ON chat_messages(group_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_cu_lookup ON conversation_users(user_id, conversation_type, conversation_id);
