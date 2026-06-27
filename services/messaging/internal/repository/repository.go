package repository

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/denmushi/denmushi/packages/shared/models"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

type Repository struct {
	pg    *pgxpool.Pool
	redis *redis.Client
}

func New(pg *pgxpool.Pool, rdb *redis.Client) *Repository {
	return &Repository{pg: pg, redis: rdb}
}

type querier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

func (r *Repository) messagesKey(chatID uuid.UUID) string {
	return fmt.Sprintf("chat:%s:messages", chatID)
}

func (r *Repository) GetUserChats(ctx context.Context, userID uuid.UUID) ([]models.Chat, error) {
	if err := r.EnsureSavedChat(ctx, userID); err != nil {
		return nil, err
	}

	rows, err := r.pg.Query(ctx, `
		SELECT c.id, c.type, c.title, c.description, c.avatar_url, c.is_trusted_circle, c.created_at,
		       (SELECT COUNT(*) FROM chat_members WHERE chat_id = c.id) as member_count
		FROM chats c
		JOIN chat_members cm ON cm.chat_id = c.id
		WHERE cm.user_id = $1
		ORDER BY CASE WHEN c.type = 3 THEN 0 ELSE 1 END, c.updated_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var chats []models.Chat
	for rows.Next() {
		var c models.Chat
		if err := rows.Scan(&c.ID, &c.Type, &c.Title, &c.Description, &c.AvatarURL, &c.IsTrustedCircle, &c.CreatedAt, &c.MemberCount); err != nil {
			return nil, err
		}
		chats = append(chats, c)
	}
	if err := r.AttachPrivateChatPeers(ctx, userID, chats); err != nil {
		return nil, err
	}
	r.EnrichChatsMetadata(ctx, userID, chats)
	return chats, nil
}

func (r *Repository) unreadKey(userID uuid.UUID) string {
	return fmt.Sprintf("unread:%s", userID)
}

func (r *Repository) EnrichChatsMetadata(ctx context.Context, userID uuid.UUID, chats []models.Chat) {
	unreadMap, _ := r.redis.HGetAll(ctx, r.unreadKey(userID)).Result()
	for i := range chats {
		if cnt, ok := unreadMap[chats[i].ID.String()]; ok {
			fmt.Sscanf(cnt, "%d", &chats[i].UnreadCount)
		}
		if last, err := r.GetLastMessage(ctx, chats[i].ID); err == nil && last != nil {
			chats[i].LastMessage = last
		}
	}
}

func (r *Repository) GetLastMessage(ctx context.Context, chatID uuid.UUID) (*models.Message, error) {
	items, err := r.redis.LRange(ctx, r.messagesKey(chatID), 0, 0).Result()
	if err != nil || len(items) == 0 {
		return nil, err
	}
	var msg models.Message
	if err := json.Unmarshal([]byte(items[0]), &msg); err != nil {
		return nil, err
	}
	if msg.DeletedAt != nil {
		return nil, nil
	}
	return &msg, nil
}

func (r *Repository) GetChatMemberIDs(ctx context.Context, chatID uuid.UUID) ([]uuid.UUID, error) {
	rows, err := r.pg.Query(ctx, `SELECT user_id FROM chat_members WHERE chat_id = $1`, chatID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func (r *Repository) IncrementUnread(ctx context.Context, chatID, senderID uuid.UUID) {
	members, err := r.GetChatMemberIDs(ctx, chatID)
	if err != nil {
		return
	}
	for _, uid := range members {
		if uid == senderID {
			continue
		}
		r.redis.HIncrBy(ctx, r.unreadKey(uid), chatID.String(), 1)
	}
}

func (r *Repository) MarkChatRead(ctx context.Context, chatID, userID uuid.UUID) {
	r.redis.HDel(ctx, r.unreadKey(userID), chatID.String())
}

func (r *Repository) EnrichMessagesWithSenders(ctx context.Context, msgs []models.Message) {
	if len(msgs) == 0 {
		return
	}
	seen := make(map[uuid.UUID]struct{})
	var ids []uuid.UUID
	for _, m := range msgs {
		if _, ok := seen[m.SenderID]; !ok {
			seen[m.SenderID] = struct{}{}
			ids = append(ids, m.SenderID)
		}
	}
	rows, err := r.pg.Query(ctx, `SELECT id, display_name, avatar_url FROM users WHERE id = ANY($1)`, ids)
	if err != nil {
		return
	}
	defer rows.Close()
	type info struct {
		name   string
		avatar *string
	}
	users := make(map[uuid.UUID]info)
	for rows.Next() {
		var id uuid.UUID
		var name string
		var avatar *string
		if err := rows.Scan(&id, &name, &avatar); err != nil {
			continue
		}
		users[id] = info{name: name, avatar: avatar}
	}
	for i := range msgs {
		if u, ok := users[msgs[i].SenderID]; ok {
			n := u.name
			msgs[i].SenderName = &n
			msgs[i].SenderAvatar = u.avatar
		}
	}
}

func (r *Repository) ClearChatMessages(ctx context.Context, chatID uuid.UUID) error {
	return r.redis.Del(ctx, r.messagesKey(chatID)).Err()
}

func (r *Repository) AttachPrivateChatPeers(ctx context.Context, userID uuid.UUID, chats []models.Chat) error {
	rows, err := r.pg.Query(ctx, `
		SELECT c.id, u.id, u.display_name, u.username, u.avatar_url
		FROM chats c
		JOIN chat_members me ON me.chat_id = c.id AND me.user_id = $1
		JOIN chat_members peer ON peer.chat_id = c.id AND peer.user_id != $1
		JOIN users u ON u.id = peer.user_id
		WHERE c.type = $2
	`, userID, models.ChatTypePrivate)
	if err != nil {
		return err
	}
	defer rows.Close()

	peers := make(map[uuid.UUID]models.ChatPeer)
	for rows.Next() {
		var chatID, peerID uuid.UUID
		var displayName string
		var username, avatarURL *string
		if err := rows.Scan(&chatID, &peerID, &displayName, &username, &avatarURL); err != nil {
			return err
		}
		peers[chatID] = models.ChatPeer{
			ID:          peerID,
			DisplayName: displayName,
			Username:    username,
			AvatarURL:   avatarURL,
		}
	}
	for i := range chats {
		if chats[i].Type == models.ChatTypePrivate {
			if peer, ok := peers[chats[i].ID]; ok {
				p := peer
				chats[i].Peer = &p
			}
		}
	}
	return nil
}

func (r *Repository) UpdateChat(ctx context.Context, chatID uuid.UUID, title *string) (*models.Chat, error) {
	_, err := r.pg.Exec(ctx, `UPDATE chats SET title = $1, updated_at = NOW() WHERE id = $2`, title, chatID)
	if err != nil {
		return nil, err
	}
	return r.getChatByID(ctx, r.pg, chatID)
}

func (r *Repository) EnsureSavedChat(ctx context.Context, userID uuid.UUID) error {
	var existingID uuid.UUID
	err := r.pg.QueryRow(ctx, `
		SELECT c.id FROM chats c
		JOIN chat_members cm ON cm.chat_id = c.id
		WHERE cm.user_id = $1 AND c.type = $2
		LIMIT 1
	`, userID, models.ChatTypeSaved).Scan(&existingID)
	if err == nil {
		return nil
	}

	title := "Избранное"
	avatar := "beetle:gold"
	chatID := uuid.New()
	_, err = r.pg.Exec(ctx,
		`INSERT INTO chats (id, type, title, avatar_url, created_by) VALUES ($1, $2, $3, $4, $5)`,
		chatID, models.ChatTypeSaved, title, avatar, userID,
	)
	if err != nil {
		return err
	}
	_, err = r.pg.Exec(ctx,
		`INSERT INTO chat_members (chat_id, user_id, role) VALUES ($1, $2, $3)`,
		chatID, userID, 2,
	)
	return err
}

func (r *Repository) CreatePrivateChat(ctx context.Context, userID, peerID uuid.UUID) (*models.Chat, error) {
	tx, err := r.pg.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var existingID uuid.UUID
	err = tx.QueryRow(ctx, `
		SELECT c.id FROM chats c
		JOIN chat_members cm1 ON cm1.chat_id = c.id AND cm1.user_id = $1
		JOIN chat_members cm2 ON cm2.chat_id = c.id AND cm2.user_id = $2
		WHERE c.type = 0
		LIMIT 1
	`, userID, peerID).Scan(&existingID)

	if err == nil {
		chat, err := r.getChatByID(ctx, tx, existingID)
		if err != nil {
			return nil, err
		}
		_ = tx.Commit(ctx)
		return chat, nil
	}

	chatID := uuid.New()
	_, err = tx.Exec(ctx,
		`INSERT INTO chats (id, type, created_by) VALUES ($1, 0, $2)`,
		chatID, userID,
	)
	if err != nil {
		return nil, err
	}

	for _, uid := range []uuid.UUID{userID, peerID} {
		_, err = tx.Exec(ctx,
			`INSERT INTO chat_members (chat_id, user_id, role) VALUES ($1, $2, $3)`,
			chatID, uid, 0,
		)
		if err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return r.getChatByID(ctx, r.pg, chatID)
}

func (r *Repository) CreateGroupChat(ctx context.Context, userID uuid.UUID, title string, memberIDs []uuid.UUID) (*models.Chat, error) {
	chatID := uuid.New()
	_, err := r.pg.Exec(ctx,
		`INSERT INTO chats (id, type, title, created_by) VALUES ($1, 1, $2, $3)`,
		chatID, title, userID,
	)
	if err != nil {
		return nil, err
	}

	allMembers := append([]uuid.UUID{userID}, memberIDs...)
	for _, uid := range allMembers {
		role := 0
		if uid == userID {
			role = 2
		}
		_, err = r.pg.Exec(ctx,
			`INSERT INTO chat_members (chat_id, user_id, role) VALUES ($1, $2, $3)`,
			chatID, uid, role,
		)
		if err != nil {
			return nil, err
		}
	}

	return r.getChatByID(ctx, r.pg, chatID)
}

func (r *Repository) getChatByID(ctx context.Context, q querier, chatID uuid.UUID) (*models.Chat, error) {
	var c models.Chat
	err := q.QueryRow(ctx, `
		SELECT id, type, title, description, avatar_url, is_trusted_circle, created_at,
		       (SELECT COUNT(*) FROM chat_members WHERE chat_id = $1)
		FROM chats WHERE id = $1
	`, chatID).Scan(&c.ID, &c.Type, &c.Title, &c.Description, &c.AvatarURL, &c.IsTrustedCircle, &c.CreatedAt, &c.MemberCount)
	if err != nil {
		return nil, err
	}
	return &c, nil
}

func (r *Repository) IsMember(ctx context.Context, chatID, userID uuid.UUID) (bool, error) {
	var exists bool
	err := r.pg.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2)`,
		chatID, userID,
	).Scan(&exists)
	return exists, err
}

func (r *Repository) StoreMessage(ctx context.Context, msg *models.Message) error {
	key := r.messagesKey(msg.ChatID)
	data, err := json.Marshal(msg)
	if err != nil {
		return err
	}

	if err := r.redis.LPush(ctx, key, string(data)).Err(); err != nil {
		return err
	}
	r.redis.LTrim(ctx, key, 0, 999)

	r.IncrementUnread(ctx, msg.ChatID, msg.SenderID)

	_, err = r.pg.Exec(ctx, `UPDATE chats SET updated_at = NOW() WHERE id = $1`, msg.ChatID)
	return err
}

func (r *Repository) GetMessages(ctx context.Context, chatID uuid.UUID, limit int64, beforeID *uuid.UUID) ([]models.Message, error) {
	key := r.messagesKey(chatID)
	start := int64(0)
	end := limit - 1
	if beforeID != nil {
		items, err := r.redis.LRange(ctx, key, 0, -1).Result()
		if err != nil {
			return nil, err
		}
		found := int64(-1)
		for i, item := range items {
			var msg models.Message
			if json.Unmarshal([]byte(item), &msg) == nil && msg.ID == *beforeID {
				found = int64(i)
				break
			}
		}
		if found < 0 {
			return []models.Message{}, nil
		}
		start = found + 1
		end = start + limit - 1
	}
	items, err := r.redis.LRange(ctx, key, start, end).Result()
	if err != nil {
		return nil, err
	}

	var messages []models.Message
	for _, item := range items {
		var msg models.Message
		if err := json.Unmarshal([]byte(item), &msg); err != nil {
			continue
		}
		messages = append(messages, msg)
	}
	for i, j := 0, len(messages)-1; i < j; i, j = i+1, j-1 {
		messages[i], messages[j] = messages[j], messages[i]
	}
	r.EnrichMessagesWithSenders(ctx, messages)
	return messages, nil
}

func (r *Repository) GetMessage(ctx context.Context, chatID, messageID uuid.UUID) (*models.Message, error) {
	return r.updateMessageInList(ctx, chatID, messageID, nil)
}

func (r *Repository) UpdateMessage(ctx context.Context, chatID, messageID uuid.UUID, updater func(*models.Message) error) (*models.Message, error) {
	return r.updateMessageInList(ctx, chatID, messageID, updater)
}

func (r *Repository) updateMessageInList(ctx context.Context, chatID, messageID uuid.UUID, updater func(*models.Message) error) (*models.Message, error) {
	key := r.messagesKey(chatID)
	items, err := r.redis.LRange(ctx, key, 0, -1).Result()
	if err != nil {
		return nil, err
	}

	for i, item := range items {
		var msg models.Message
		if err := json.Unmarshal([]byte(item), &msg); err != nil {
			continue
		}
		if msg.ID != messageID {
			continue
		}
		if updater != nil {
			if err := updater(&msg); err != nil {
				return nil, err
			}
			updated, err := json.Marshal(msg)
			if err != nil {
				return nil, err
			}
			if err := r.redis.LSet(ctx, key, int64(i), string(updated)).Err(); err != nil {
				return nil, err
			}
		}
		return &msg, nil
	}
	return nil, fmt.Errorf("message not found")
}

func (r *Repository) SetTyping(ctx context.Context, chatID, userID uuid.UUID) {
	key := fmt.Sprintf("typing:%s", chatID)
	r.redis.HSet(ctx, key, userID.String(), time.Now().Unix())
	r.redis.Expire(ctx, key, 5*time.Second)
}

func (r *Repository) PublishEvent(ctx context.Context, channel string, data string) error {
	return r.redis.Publish(ctx, channel, data).Err()
}

func (r *Repository) TouchChat(ctx context.Context, chatID uuid.UUID) {
	_, _ = r.pg.Exec(ctx, `UPDATE chats SET updated_at = NOW() WHERE id = $1`, chatID)
}
