CREATE KEYSPACE IF NOT EXISTS denmushi
WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 1};

USE denmushi;

-- Messages (partitioned by chat_id, clustered by created_at DESC)
CREATE TABLE IF NOT EXISTS messages (
    chat_id UUID,
    message_id TIMEUUID,
    sender_id UUID,
    message_type SMALLINT,  -- 0=text, 1=photo, 2=video, 3=file, 4=voice, 5=location, 6=contact
    content TEXT,
    media_url TEXT,
    media_meta TEXT,        -- JSON: size, duration, dimensions
    reply_to TIMEUUID,
    forwarded_from UUID,
    is_signed BOOLEAN,
    signature_data TEXT,
    edited_at TIMESTAMP,
    deleted_at TIMESTAMP,
    created_at TIMESTAMP,
    PRIMARY KEY ((chat_id), created_at, message_id)
) WITH CLUSTERING ORDER BY (created_at DESC, message_id ASC);

CREATE INDEX IF NOT EXISTS messages_by_id ON messages (message_id);

-- Message reactions
CREATE TABLE IF NOT EXISTS message_reactions (
    chat_id UUID,
    message_id TIMEUUID,
    user_id UUID,
    emoji TEXT,
    created_at TIMESTAMP,
    PRIMARY KEY ((chat_id, message_id), user_id)
);

-- Read receipts
CREATE TABLE IF NOT EXISTS read_receipts (
    chat_id UUID,
    user_id UUID,
    last_read_message_id TIMEUUID,
    last_read_at TIMESTAMP,
    PRIMARY KEY ((chat_id), user_id)
);

-- User inbox (denormalized for fast chat list)
CREATE TABLE IF NOT EXISTS user_inbox (
    user_id UUID,
    chat_id UUID,
    last_message_id TIMEUUID,
    last_message_preview TEXT,
    last_message_at TIMESTAMP,
    unread_count INT,
    is_pinned BOOLEAN,
    PRIMARY KEY (user_id, last_message_at, chat_id)
) WITH CLUSTERING ORDER BY (last_message_at DESC, chat_id ASC);

-- Presence
CREATE TABLE IF NOT EXISTS presence (
    user_id UUID PRIMARY KEY,
    status SMALLINT,  -- 0=offline, 1=online, 2=away
    last_seen_at TIMESTAMP
);

-- Typing indicators (TTL handled at app level)
CREATE TABLE IF NOT EXISTS typing (
    chat_id UUID,
    user_id UUID,
    started_at TIMESTAMP,
    PRIMARY KEY (chat_id, user_id)
);
