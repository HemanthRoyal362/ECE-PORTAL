-- Add reply_to_id column to both message tables for quote-reply feature

ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id INT NULL;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS reply_to_id INT NULL;
