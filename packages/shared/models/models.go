package models

import (
	"time"

	"github.com/google/uuid"
)

type User struct {
	ID                uuid.UUID  `json:"id"`
	Phone             *string    `json:"phone,omitempty"`
	Email             *string    `json:"email,omitempty"`
	DisplayName       string     `json:"display_name"`
	AvatarURL         *string    `json:"avatar_url,omitempty"`
	Username          *string    `json:"username,omitempty"`
	Bio               string     `json:"bio,omitempty"`
	IsVerified        bool       `json:"is_verified"`
	VerificationLevel int        `json:"verification_level"`
	LastSeenAt        *time.Time `json:"last_seen_at,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
}

type Chat struct {
	ID              uuid.UUID `json:"id"`
	Type            int       `json:"type"`
	Title           *string   `json:"title,omitempty"`
	Description     *string   `json:"description,omitempty"`
	AvatarURL       *string   `json:"avatar_url,omitempty"`
	IsTrustedCircle bool      `json:"is_trusted_circle"`
	MemberCount     int       `json:"member_count,omitempty"`
	Peer            *ChatPeer `json:"peer,omitempty"`
	LastMessage     *Message  `json:"last_message,omitempty"`
	UnreadCount     int       `json:"unread_count"`
	CreatedAt       time.Time `json:"created_at"`
}

type ChatPeer struct {
	ID          uuid.UUID `json:"id"`
	DisplayName string    `json:"display_name"`
	Username    *string   `json:"username,omitempty"`
	AvatarURL   *string   `json:"avatar_url,omitempty"`
}

type ReplyPreview struct {
	ID       uuid.UUID `json:"id"`
	SenderID uuid.UUID `json:"sender_id"`
	Content  string    `json:"content"`
}

type MessageReaction struct {
	Emoji  string    `json:"emoji"`
	UserID uuid.UUID `json:"user_id"`
}

type Message struct {
	ID                uuid.UUID         `json:"id"`
	ChatID            uuid.UUID         `json:"chat_id"`
	SenderID          uuid.UUID         `json:"sender_id"`
	Type              int               `json:"type"`
	Content           string            `json:"content,omitempty"`
	MediaURL          *string           `json:"media_url,omitempty"`
	ReplyTo           *uuid.UUID        `json:"reply_to,omitempty"`
	ReplyPreview      *ReplyPreview     `json:"reply_preview,omitempty"`
	ForwardedFrom     *uuid.UUID        `json:"forwarded_from,omitempty"`
	ForwardedFromChat *uuid.UUID        `json:"forwarded_from_chat,omitempty"`
	Reactions         []MessageReaction `json:"reactions,omitempty"`
	SenderName        *string           `json:"sender_name,omitempty"`
	SenderAvatar      *string           `json:"sender_avatar,omitempty"`
	IsSigned          bool              `json:"is_signed"`
	EditedAt          *time.Time        `json:"edited_at,omitempty"`
	DeletedAt         *time.Time        `json:"deleted_at,omitempty"`
	CreatedAt         time.Time         `json:"created_at"`
}

const (
	ChatTypePrivate = 0
	ChatTypeGroup   = 1
	ChatTypeChannel = 2
	ChatTypeSaved   = 3 // «Избранное» — личные заметки

	MsgTypeText     = 0
	MsgTypePhoto    = 1
	MsgTypeVideo    = 2
	MsgTypeFile     = 3
	MsgTypeVoice    = 4
	MsgTypeLocation = 5
	MsgTypeContact  = 6

	VerifyNone  = 0
	VerifyPhone = 1
	VerifyESIA  = 2
	VerifyECP   = 3
)
