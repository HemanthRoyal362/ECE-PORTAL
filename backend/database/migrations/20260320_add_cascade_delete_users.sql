-- Fix all foreign keys referencing users(id) that are missing ON DELETE CASCADE / SET NULL
-- This resolves "Unable to delete row as it is currently referenced by a foreign key constraint" errors

-- Helper: Drop a constraint if it exists then re-add with CASCADE
-- PostgreSQL syntax

-- 1. messages table (sender_id, receiver_id)
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_sender_id_fkey;
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_receiver_id_fkey;
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_ibfk_1;
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_ibfk_2;
ALTER TABLE messages ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE messages ADD CONSTRAINT messages_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE;

-- 2. chat_messages table (sender_id)
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_sender_id_fkey;
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_ibfk_2;
ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE;

-- 3. chat_group_members table (user_id)
ALTER TABLE chat_group_members DROP CONSTRAINT IF EXISTS chat_group_members_user_id_fkey;
ALTER TABLE chat_group_members DROP CONSTRAINT IF EXISTS chat_group_members_ibfk_2;
ALTER TABLE chat_group_members DROP CONSTRAINT IF EXISTS fk_conversation_users_user;
ALTER TABLE chat_group_members ADD CONSTRAINT chat_group_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- 4. chat_groups table (created_by)
ALTER TABLE chat_groups DROP CONSTRAINT IF EXISTS chat_groups_created_by_fkey;
ALTER TABLE chat_groups DROP CONSTRAINT IF EXISTS chat_groups_ibfk_1;
ALTER TABLE chat_groups ADD CONSTRAINT chat_groups_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;

-- 5. announcements table (author_id)
ALTER TABLE announcements DROP CONSTRAINT IF EXISTS announcements_author_id_fkey;
ALTER TABLE announcements DROP CONSTRAINT IF EXISTS announcements_ibfk_1;
ALTER TABLE announcements ADD CONSTRAINT announcements_author_id_fkey FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE;

-- 6. attendance table (student_id)
ALTER TABLE attendance DROP CONSTRAINT IF EXISTS attendance_student_id_fkey;
ALTER TABLE attendance DROP CONSTRAINT IF EXISTS attendance_ibfk_1;
ALTER TABLE attendance ADD CONSTRAINT attendance_student_id_fkey FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE;

-- 7. marks table (student_id)
ALTER TABLE marks DROP CONSTRAINT IF EXISTS marks_student_id_fkey;
ALTER TABLE marks DROP CONSTRAINT IF EXISTS marks_ibfk_1;
ALTER TABLE marks ADD CONSTRAINT marks_student_id_fkey FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE;

-- 8. student_classes table (student_id)
ALTER TABLE student_classes DROP CONSTRAINT IF EXISTS student_classes_student_id_fkey;
ALTER TABLE student_classes DROP CONSTRAINT IF EXISTS student_classes_ibfk_2;
ALTER TABLE student_classes ADD CONSTRAINT student_classes_student_id_fkey FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE;

-- 9. classes table (hod_id) - SET NULL so class remains if HOD deleted
ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_hod_id_fkey;
ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_ibfk_1;
ALTER TABLE classes ADD CONSTRAINT classes_hod_id_fkey FOREIGN KEY (hod_id) REFERENCES users(id) ON DELETE SET NULL;

-- 10. extra_classes table (created_by)
ALTER TABLE extra_classes DROP CONSTRAINT IF EXISTS extra_classes_created_by_fkey;
ALTER TABLE extra_classes DROP CONSTRAINT IF EXISTS extra_classes_ibfk_3;
ALTER TABLE extra_classes ADD CONSTRAINT extra_classes_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;

-- 11. complaints table (student_id)
ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_student_id_fkey;
ALTER TABLE complaints DROP CONSTRAINT IF EXISTS fk_complaints_student;
ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_ibfk_1;
ALTER TABLE complaints ADD CONSTRAINT complaints_student_id_fkey FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE;

-- 12. message_reactions table (user_id) - should already have CASCADE but ensure it
ALTER TABLE message_reactions DROP CONSTRAINT IF EXISTS message_reactions_user_id_fkey;
ALTER TABLE message_reactions ADD CONSTRAINT message_reactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
