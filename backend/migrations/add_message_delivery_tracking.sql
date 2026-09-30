-- Add delivery marker for chat participants.
-- Delivery indicates the recipient's app fetched conversation/message data.

ALTER TABLE conversation_participants
ADD COLUMN last_delivered_at VARCHAR(30);
