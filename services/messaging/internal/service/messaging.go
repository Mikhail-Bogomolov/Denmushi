package service

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/denmushi/denmushi/packages/shared/models"
	"github.com/denmushi/denmushi/services/messaging/internal/repository"
	"github.com/google/uuid"
	"go.uber.org/zap"
)

type MessagingService struct {
	repo *repository.Repository
	log  *zap.Logger
}

func New(repo *repository.Repository, log *zap.Logger) *MessagingService {
	return &MessagingService{repo: repo, log: log}
}

func (s *MessagingService) ListChats(ctx context.Context, userID uuid.UUID) ([]models.Chat, error) {
	return s.repo.GetUserChats(ctx, userID)
}

func (s *MessagingService) CreatePrivateChat(ctx context.Context, userID, peerID uuid.UUID) (*models.Chat, error) {
	if userID == peerID {
		return nil, fmt.Errorf("cannot create chat with yourself")
	}
	chat, err := s.repo.CreatePrivateChat(ctx, userID, peerID)
	if err != nil {
		return nil, err
	}
	chats := []models.Chat{*chat}
	_ = s.repo.AttachPrivateChatPeers(ctx, userID, chats)
	return &chats[0], nil
}

type CreateGroupRequest struct {
	Title     string      `json:"title"`
	MemberIDs []uuid.UUID `json:"member_ids"`
}

func (s *MessagingService) CreateGroup(ctx context.Context, userID uuid.UUID, req CreateGroupRequest) (*models.Chat, error) {
	if req.Title == "" {
		return nil, fmt.Errorf("title is required")
	}
	return s.repo.CreateGroupChat(ctx, userID, req.Title, req.MemberIDs)
}

type SendMessageRequest struct {
	Type     int        `json:"type"`
	Content  string     `json:"content"`
	MediaURL *string    `json:"media_url,omitempty"`
	ReplyTo  *uuid.UUID `json:"reply_to,omitempty"`
}

type UpdateChatRequest struct {
	Title string `json:"title"`
}

func (s *MessagingService) UpdateChat(ctx context.Context, chatID, userID uuid.UUID, req UpdateChatRequest) (*models.Chat, error) {
	if err := s.ensureMember(ctx, chatID, userID); err != nil {
		return nil, err
	}
	trimmed := strings.TrimSpace(req.Title)
	var titlePtr *string
	if trimmed != "" {
		titlePtr = &trimmed
	}
	chat, err := s.repo.UpdateChat(ctx, chatID, titlePtr)
	if err != nil {
		return nil, err
	}
	if chat.Type == models.ChatTypePrivate {
		chats := []models.Chat{*chat}
		_ = s.repo.AttachPrivateChatPeers(ctx, userID, chats)
		if len(chats) > 0 {
			chat = &chats[0]
		}
	}
	return chat, nil
}

func (s *MessagingService) SendMessage(ctx context.Context, chatID, senderID uuid.UUID, req SendMessageRequest) (*models.Message, error) {
	if err := s.ensureMember(ctx, chatID, senderID); err != nil {
		return nil, err
	}
	if req.Content == "" && req.Type == models.MsgTypeText {
		return nil, fmt.Errorf("content is required")
	}
	if req.Type != models.MsgTypeText && req.MediaURL == nil {
		return nil, fmt.Errorf("media_url is required for attachments")
	}

	msg := &models.Message{
		ID:        uuid.New(),
		ChatID:    chatID,
		SenderID:  senderID,
		Type:      req.Type,
		Content:   req.Content,
		MediaURL:  req.MediaURL,
		ReplyTo:   req.ReplyTo,
		CreatedAt: time.Now(),
	}

	if req.ReplyTo != nil {
		reply, err := s.repo.GetMessage(ctx, chatID, *req.ReplyTo)
		if err == nil && reply.DeletedAt == nil {
			preview := reply.Content
			if len(preview) > 120 {
				preview = preview[:120] + "…"
			}
			msg.ReplyPreview = &models.ReplyPreview{
				ID:       reply.ID,
				SenderID: reply.SenderID,
				Content:  preview,
			}
		}
	}

	if err := s.repo.StoreMessage(ctx, msg); err != nil {
		return nil, err
	}
	s.publishMessageEvent(ctx, chatID, "new_message", msg)
	return msg, nil
}

type EditMessageRequest struct {
	Content string `json:"content"`
}

func (s *MessagingService) EditMessage(ctx context.Context, chatID, messageID, userID uuid.UUID, req EditMessageRequest) (*models.Message, error) {
	if err := s.ensureMember(ctx, chatID, userID); err != nil {
		return nil, err
	}
	if req.Content == "" {
		return nil, fmt.Errorf("content is required")
	}

	msg, err := s.repo.UpdateMessage(ctx, chatID, messageID, func(m *models.Message) error {
		if m.SenderID != userID {
			return fmt.Errorf("only author can edit message")
		}
		if m.DeletedAt != nil {
			return fmt.Errorf("cannot edit deleted message")
		}
		if m.Type != models.MsgTypeText {
			return fmt.Errorf("only text messages can be edited")
		}
		now := time.Now()
		m.Content = req.Content
		m.EditedAt = &now
		return nil
	})
	if err != nil {
		return nil, err
	}

	s.publishMessageEvent(ctx, chatID, "message_updated", msg)
	return msg, nil
}

type DeleteMessageRequest struct {
	ForEveryone bool `json:"for_everyone"`
}

func (s *MessagingService) DeleteMessage(ctx context.Context, chatID, messageID, userID uuid.UUID, req DeleteMessageRequest) error {
	if err := s.ensureMember(ctx, chatID, userID); err != nil {
		return err
	}

	_, err := s.repo.UpdateMessage(ctx, chatID, messageID, func(m *models.Message) error {
		if req.ForEveryone {
			if m.SenderID != userID {
				return fmt.Errorf("only author can delete for everyone")
			}
			now := time.Now()
			m.DeletedAt = &now
			m.Content = ""
			m.ReplyPreview = nil
			m.Reactions = nil
		} else {
			return fmt.Errorf("delete for me is not supported yet")
		}
		return nil
	})
	if err != nil {
		return err
	}

	s.publish(ctx, chatID, "message_deleted", messageID, map[string]any{"for_everyone": req.ForEveryone})
	return nil
}

type ForwardMessageRequest struct {
	TargetChatID uuid.UUID `json:"target_chat_id"`
}

func (s *MessagingService) ForwardMessage(ctx context.Context, sourceChatID, messageID, userID uuid.UUID, req ForwardMessageRequest) (*models.Message, error) {
	if err := s.ensureMember(ctx, sourceChatID, userID); err != nil {
		return nil, err
	}
	if err := s.ensureMember(ctx, req.TargetChatID, userID); err != nil {
		return nil, fmt.Errorf("not a member of target chat")
	}

	original, err := s.repo.GetMessage(ctx, sourceChatID, messageID)
	if err != nil {
		return nil, err
	}
	if original.DeletedAt != nil {
		return nil, fmt.Errorf("cannot forward deleted message")
	}

	forwarded := &models.Message{
		ID:                uuid.New(),
		ChatID:            req.TargetChatID,
		SenderID:          userID,
		Type:              original.Type,
		Content:           original.Content,
		MediaURL:          original.MediaURL,
		ForwardedFrom:     &original.ID,
		ForwardedFromChat: &sourceChatID,
		CreatedAt:         time.Now(),
	}

	if err := s.repo.StoreMessage(ctx, forwarded); err != nil {
		return nil, err
	}

	s.publishMessageEvent(ctx, req.TargetChatID, "new_message", forwarded)
	return forwarded, nil
}

type ReactionRequest struct {
	Emoji string `json:"emoji"`
}

func (s *MessagingService) ToggleReaction(ctx context.Context, chatID, messageID, userID uuid.UUID, req ReactionRequest) (*models.Message, error) {
	if err := s.ensureMember(ctx, chatID, userID); err != nil {
		return nil, err
	}
	if req.Emoji == "" {
		return nil, fmt.Errorf("emoji is required")
	}

	msg, err := s.repo.UpdateMessage(ctx, chatID, messageID, func(m *models.Message) error {
		if m.DeletedAt != nil {
			return fmt.Errorf("cannot react to deleted message")
		}
		found := -1
		for i, r := range m.Reactions {
			if r.UserID == userID && r.Emoji == req.Emoji {
				found = i
				break
			}
		}
		if found >= 0 {
			m.Reactions = append(m.Reactions[:found], m.Reactions[found+1:]...)
		} else {
			// remove other reaction from same user (one reaction per user like Telegram default)
			filtered := m.Reactions[:0]
			for _, r := range m.Reactions {
				if r.UserID != userID {
					filtered = append(filtered, r)
				}
			}
			m.Reactions = append(filtered, models.MessageReaction{Emoji: req.Emoji, UserID: userID})
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	s.publishMessageEvent(ctx, chatID, "message_updated", msg)
	return msg, nil
}

func (s *MessagingService) GetMessages(ctx context.Context, chatID, userID uuid.UUID, limit int64, beforeID *uuid.UUID) ([]models.Message, error) {
	if err := s.ensureMember(ctx, chatID, userID); err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	msgs, err := s.repo.GetMessages(ctx, chatID, limit, beforeID)
	if err != nil {
		return nil, err
	}
	if beforeID == nil {
		s.repo.MarkChatRead(ctx, chatID, userID)
	}
	return msgs, nil
}

func (s *MessagingService) MarkChatRead(ctx context.Context, chatID, userID uuid.UUID) error {
	if err := s.ensureMember(ctx, chatID, userID); err != nil {
		return err
	}
	s.repo.MarkChatRead(ctx, chatID, userID)
	return nil
}

func (s *MessagingService) ClearChatHistory(ctx context.Context, chatID, userID uuid.UUID) error {
	if err := s.ensureMember(ctx, chatID, userID); err != nil {
		return err
	}
	if err := s.repo.ClearChatMessages(ctx, chatID); err != nil {
		return err
	}
	s.publish(ctx, chatID, "chat_cleared", uuid.Nil, nil)
	return nil
}

func (s *MessagingService) GetMessageByID(ctx context.Context, chatID, messageID, userID uuid.UUID) (*models.Message, error) {
	if err := s.ensureMember(ctx, chatID, userID); err != nil {
		return nil, err
	}
	msg, err := s.repo.GetMessage(ctx, chatID, messageID)
	if err != nil {
		return nil, err
	}
	msgs := []models.Message{*msg}
	s.repo.EnrichMessagesWithSenders(ctx, msgs)
	return &msgs[0], nil
}

func (s *MessagingService) SetTyping(ctx context.Context, chatID, userID uuid.UUID) {
	s.repo.SetTyping(ctx, chatID, userID)
	s.publish(ctx, chatID, "typing", uuid.Nil, map[string]any{"user_id": userID.String()})
}

func (s *MessagingService) ensureMember(ctx context.Context, chatID, userID uuid.UUID) error {
	member, err := s.repo.IsMember(ctx, chatID, userID)
	if err != nil {
		return err
	}
	if !member {
		return fmt.Errorf("not a member of this chat")
	}
	return nil
}

func (s *MessagingService) publishMessageEvent(ctx context.Context, chatID uuid.UUID, eventType string, msg *models.Message) {
	preview := msg.Content
	if msg.Type != models.MsgTypeText {
		switch msg.Type {
		case models.MsgTypePhoto:
			preview = "📷 Фото"
		case models.MsgTypeVideo:
			preview = "🎬 Видео"
		default:
			preview = "📎 Файл"
		}
	}
	if msg.DeletedAt != nil {
		preview = ""
	}
	extra := map[string]any{
		"sender_id":  msg.SenderID.String(),
		"preview":    preview,
		"created_at": msg.CreatedAt,
		"msg_type":   msg.Type,
	}
	s.publish(ctx, chatID, eventType, msg.ID, extra)
}

func (s *MessagingService) publish(ctx context.Context, chatID uuid.UUID, eventType string, messageID uuid.UUID, extra map[string]any) {
	payload := map[string]any{
		"type":    eventType,
		"chat_id": chatID.String(),
	}
	if messageID != uuid.Nil {
		payload["message_id"] = messageID.String()
	}
	for k, v := range extra {
		payload[k] = v
	}
	data, _ := json.Marshal(payload)
	_ = s.repo.PublishEvent(ctx, fmt.Sprintf("chat:%s", chatID), string(data))
}
