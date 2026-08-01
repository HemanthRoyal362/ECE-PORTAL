-- Add missing columns to chat_messages
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachments TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMP;

-- Add missing columns to messages
ALTER TABLE messages ADD COLUMN IF NOT EXISTS attachments TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMP;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_deleted SMALLINT NOT NULL DEFAULT 0;

-- Allow content to be nullable (attachment-only messages)
ALTER TABLE messages ALTER COLUMN content DROP NOT NULL;

-- Fix receiver_id foreign key: change NO ACTION to CASCADE
-- Drop the old constraint and recreate with CASCADE
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_receiver_id_fkey;
ALTER TABLE messages
  ADD CONSTRAINT messages_receiver_id_fkey
  FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE;

-- Add performance indexes for message queries
CREATE INDEX IF NOT EXISTS idx_messages_conversation
  ON messages(sender_id, receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_read
  ON messages(receiver_id, is_read);
