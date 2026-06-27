package handler

import (
	"encoding/json"
	"net/http"
	"strings"

	sharedauth "github.com/denmushi/denmushi/packages/shared/auth"
	"github.com/denmushi/denmushi/packages/shared/config"
	"github.com/denmushi/denmushi/packages/shared/httputil"
	"github.com/denmushi/denmushi/services/auth/internal/service"
	"go.uber.org/zap"
)

type Handler struct {
	svc *service.AuthService
	jwt *sharedauth.JWTManager
	log *zap.Logger
}

func New(svc *service.AuthService, cfg *config.Config, log *zap.Logger) *Handler {
	return &Handler{
		svc: svc,
		jwt: sharedauth.NewJWTManager(cfg.JWTSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL),
		log: log,
	}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /health", h.health)
	mux.HandleFunc("POST /api/v1/auth/send-code", h.sendCode)
	mux.HandleFunc("POST /api/v1/auth/verify-code", h.verifyCode)
	mux.HandleFunc("GET /api/v1/users/me", h.auth(h.getMe))
	mux.HandleFunc("PATCH /api/v1/users/me", h.auth(h.updateMe))
	mux.HandleFunc("DELETE /api/v1/users/me", h.auth(h.deleteMe))
	mux.HandleFunc("GET /api/v1/users/search", h.auth(h.searchUsers))
}

func (h *Handler) health(w http.ResponseWriter, r *http.Request) {
	httputil.JSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "auth"})
}

func (h *Handler) auth(next func(http.ResponseWriter, *http.Request, *sharedauth.Claims)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		if token == "" {
			httputil.Error(w, http.StatusUnauthorized, "требуется авторизация", "UNAUTHORIZED")
			return
		}
		claims, err := h.jwt.Validate(token)
		if err != nil {
			httputil.Error(w, http.StatusUnauthorized, "недействительный токен", "UNAUTHORIZED")
			return
		}
		next(w, r, claims)
	}
}

func (h *Handler) sendCode(w http.ResponseWriter, r *http.Request) {
	var req service.SendCodeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "некорректный запрос", "BAD_REQUEST")
		return
	}

	resp, err := h.svc.SendCode(r.Context(), req)
	if err != nil {
		h.log.Warn("send code failed", zap.Error(err))
		httputil.Error(w, http.StatusBadRequest, err.Error(), "SEND_CODE_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, resp)
}

func (h *Handler) verifyCode(w http.ResponseWriter, r *http.Request) {
	var req service.VerifyCodeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "некорректный запрос", "BAD_REQUEST")
		return
	}

	resp, err := h.svc.VerifyCode(r.Context(), req)
	if err != nil {
		h.log.Warn("verify code failed", zap.Error(err))
		httputil.Error(w, http.StatusUnauthorized, err.Error(), "VERIFY_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, resp)
}

func (h *Handler) getMe(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	user, err := h.svc.GetProfile(r.Context(), claims.UserID)
	if err != nil {
		httputil.Error(w, http.StatusNotFound, "пользователь не найден", "NOT_FOUND")
		return
	}
	httputil.JSON(w, http.StatusOK, user)
}

func (h *Handler) updateMe(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	var req service.UpdateProfileRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.Error(w, http.StatusBadRequest, "некорректный запрос", "BAD_REQUEST")
		return
	}
	user, err := h.svc.UpdateProfile(r.Context(), claims.UserID, req)
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error(), "UPDATE_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, user)
}

func (h *Handler) deleteMe(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	if err := h.svc.DeleteAccount(r.Context(), claims.UserID); err != nil {
		httputil.Error(w, http.StatusInternalServerError, err.Error(), "DELETE_FAILED")
		return
	}
	httputil.JSON(w, http.StatusOK, map[string]bool{"deleted": true})
}

func (h *Handler) searchUsers(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	_ = claims
	q := r.URL.Query().Get("q")
	users, err := h.svc.SearchUsers(r.Context(), q, 10)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "ошибка поиска", "INTERNAL")
		return
	}
	if users == nil {
		users = []service.UserInfo{}
	}
	httputil.JSON(w, http.StatusOK, map[string]any{"users": users})
}
