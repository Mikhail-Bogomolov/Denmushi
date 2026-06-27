package handler

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	sharedauth "github.com/denmushi/denmushi/packages/shared/auth"
	"github.com/denmushi/denmushi/packages/shared/config"
	"github.com/denmushi/denmushi/packages/shared/httputil"
	"github.com/denmushi/denmushi/packages/shared/models"
	"github.com/denmushi/denmushi/services/messaging/internal/service"
	"github.com/google/uuid"
	"go.uber.org/zap"
)

type Handler struct {
	svc *service.MessagingService
	jwt *sharedauth.JWTManager
	log *zap.Logger
}

func New(svc *service.MessagingService, cfg *config.Config, log *zap.Logger) *Handler {
	return &Handler{
		svc: svc,
		jwt: sharedauth.NewJWTManager(cfg.JWTSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL),
		log: log,
	}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /health", h.health)
	mux.HandleFunc("GET /api/v1/chats", h.auth(h.listChats))
	mux.HandleFunc("POST /api/v1/chats/private", h.auth(h.createPrivateChat))
	mux.HandleFunc("POST /api/v1/chats/group", h.auth(h.createGroup))
	mux.HandleFunc("GET /api/v1/chats/{chatID}/messages", h.auth(h.getMessages))
	mux.HandleFunc("GET /api/v1/chats/{chatID}/messages/{messageID}", h.auth(h.getMessage))
	mux.HandleFunc("POST /api/v1/chats/{chatID}/messages", h.auth(h.sendMessage))
	mux.HandleFunc("PATCH /api/v1/chats/{chatID}/messages/{messageID}", h.auth(h.editMessage))
	mux.HandleFunc("DELETE /api/v1/chats/{chatID}/messages/{messageID}", h.auth(h.deleteMessage))
	mux.HandleFunc("POST /api/v1/chats/{chatID}/messages/{messageID}/forward", h.auth(h.forwardMessage))
	mux.HandleFunc("POST /api/v1/chats/{chatID}/messages/{messageID}/reactions", h.auth(h.toggleReaction))
	mux.HandleFunc("POST /api/v1/chats/{chatID}/typing", h.auth(h.setTyping))
	mux.HandleFunc("PATCH /api/v1/chats/{chatID}", h.auth(h.updateChat))
	mux.HandleFunc("POST /api/v1/chats/{chatID}/read", h.auth(h.markChatRead))
	mux.HandleFunc("DELETE /api/v1/chats/{chatID}/messages", h.auth(h.clearChatHistory))
	h.registerMedia(mux)
}

func (h *Handler) health(w http.ResponseWriter, r *http.Request) {
	httputil.JSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "messaging"})
}

func (h *Handler) auth(next func(http.ResponseWriter, *http.Request, *sharedauth.Claims)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := r.Header.Get("Authorization")
		if token == "" {
			httputil.Error(w, http.StatusUnauthorized, "missing authorization", "UNAUTHORIZED")
			return
		}
		token = strings.TrimPrefix(token, "Bearer ")
		claims, err := h.jwt.Validate(token)
		if err != nil {
			httputil.Error(w, http.StatusUnauthorized, "invalid token", "UNAUTHORIZED")
			return
		}
		next(w, r, claims)
	}
}

func (h *Handler) parseChatID(r *http.Request) (uuid.UUID, error) {
	return uuid.Parse(r.PathValue("chatID"))
}

func (h *Handler) parseMessageID(r *http.Request) (uuid.UUID, error) {
	return uuid.Parse(r.PathValue("messageID"))
}

func (h *Handler) listChats(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chats, err := h.svc.ListChats(r.Context(), claims.UserID)
	if err != nil {
		h.log.Error("list chats failed", zap.Error(err))
		httputil.Error(w, http.StatusInternalServerError, "failed to list chats", "INTERNAL")
		return
	}
	if chats == nil {
		chats = []models.Chat{}
	}
	httputil.JSON(w, http.StatusOK, map[string]any{"chats": chats})
}

func (h *Handler) createPrivateChat(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	var req struct {
		PeerID uuid.UUID `json:"peer_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid request", "BAD_REQUEST")
		return
	}
	chat, err := h.svc.CreatePrivateChat(r.Context(), claims.UserID, req.PeerID)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "CREATE_FAILED")
		return
	}
	httputil.JSON(w, http.StatusCreated, chat)
}

func (h *Handler) createGroup(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	var req service.CreateGroupRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid request", "BAD_REQUEST")
		return
	}
	chat, err := h.svc.CreateGroup(r.Context(), claims.UserID, req)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "CREATE_FAILED")
		return
	}
	httputil.JSON(w, http.StatusCreated, chat)
}

func (h *Handler) getMessages(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	limit := int64(50)
	if l := r.URL.Query().Get("limit"); l != "" {
		if n, err := strconv.ParseInt(l, 10, 64); err == nil && n > 0 {
			limit = n
		}
	}
	var beforeID *uuid.UUID
	if b := r.URL.Query().Get("before"); b != "" {
		if id, err := uuid.Parse(b); err == nil {
			beforeID = &id
		}
	}
	messages, err := h.svc.GetMessages(r.Context(), chatID, claims.UserID, limit, beforeID)
	if err != nil {
		httputil.Error(w, http.StatusForbidden, err.Error(), "FORBIDDEN")
		return
	}
	if messages == nil {
		messages = []models.Message{}
	}
	httputil.JSON(w, http.StatusOK, map[string]any{"messages": messages})
}

func (h *Handler) getMessage(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	messageID, err := h.parseMessageID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid message id", "BAD_REQUEST")
		return
	}
	msg, err := h.svc.GetMessageByID(r.Context(), chatID, messageID, claims.UserID)
	if err != nil {
		httputil.Error(w, http.StatusNotFound, err.Error(), "NOT_FOUND")
		return
	}
	httputil.JSON(w, http.StatusOK, msg)
}

func (h *Handler) sendMessage(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	var req service.SendMessageRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid request", "BAD_REQUEST")
		return
	}
	msg, err := h.svc.SendMessage(r.Context(), chatID, claims.UserID, req)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "SEND_FAILED")
		return
	}
	httputil.JSON(w, http.StatusCreated, msg)
}

func (h *Handler) editMessage(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	messageID, err := h.parseMessageID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid message id", "BAD_REQUEST")
		return
	}
	var req service.EditMessageRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid request", "BAD_REQUEST")
		return
	}
	msg, err := h.svc.EditMessage(r.Context(), chatID, messageID, claims.UserID, req)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "EDIT_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, msg)
}

func (h *Handler) deleteMessage(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	messageID, err := h.parseMessageID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid message id", "BAD_REQUEST")
		return
	}
	var req service.DeleteMessageRequest
	_ = json.NewDecoder(r.Body).Decode(&req)
	if err := h.svc.DeleteMessage(r.Context(), chatID, messageID, claims.UserID, req); err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "DELETE_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) forwardMessage(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	messageID, err := h.parseMessageID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid message id", "BAD_REQUEST")
		return
	}
	var req service.ForwardMessageRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid request", "BAD_REQUEST")
		return
	}
	msg, err := h.svc.ForwardMessage(r.Context(), chatID, messageID, claims.UserID, req)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "FORWARD_FAILED")
		return
	}
	httputil.JSON(w, http.StatusCreated, msg)
}

func (h *Handler) toggleReaction(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	messageID, err := h.parseMessageID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid message id", "BAD_REQUEST")
		return
	}
	var req service.ReactionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid request", "BAD_REQUEST")
		return
	}
	msg, err := h.svc.ToggleReaction(r.Context(), chatID, messageID, claims.UserID, req)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "REACTION_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, msg)
}

func (h *Handler) setTyping(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	h.svc.SetTyping(r.Context(), chatID, claims.UserID)
	httputil.JSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) updateChat(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	var req service.UpdateChatRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid request", "BAD_REQUEST")
		return
	}
	chat, err := h.svc.UpdateChat(r.Context(), chatID, claims.UserID, req)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "UPDATE_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, chat)
}

func (h *Handler) markChatRead(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	if err := h.svc.MarkChatRead(r.Context(), chatID, claims.UserID); err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "READ_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) clearChatHistory(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	chatID, err := h.parseChatID(r)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "invalid chat id", "BAD_REQUEST")
		return
	}
	if err := h.svc.ClearChatHistory(r.Context(), chatID, claims.UserID); err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "CLEAR_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, map[string]bool{"ok": true})
}
