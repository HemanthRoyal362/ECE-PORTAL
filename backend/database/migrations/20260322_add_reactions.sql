-- Message reactions table
CREATE TABLE IF NOT EXISTS message_reactions (
    id SERIAL PRIMARY KEY,
    message_type VARCHAR(10) NOT NULL,
    message_id INT NOT NULL,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    emoji VARCHAR(20) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (message_type, message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_reactions_msg ON message_reactions(message_type, message_id);
