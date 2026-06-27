package service

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"time"

	sharedauth "github.com/denmushi/denmushi/packages/shared/auth"
	"github.com/denmushi/denmushi/packages/shared/config"
	"github.com/denmushi/denmushi/services/auth/internal/repository"
	"github.com/google/uuid"
	"go.uber.org/zap"
)

type AuthService struct {
	repo   *repository.Repository
	jwt    *sharedauth.JWTManager
	log    *zap.Logger
	smsStub bool
}

func New(repo *repository.Repository, cfg *config.Config, log *zap.Logger) *AuthService {
	return &AuthService{
		repo: repo,
		jwt:  sharedauth.NewJWTManager(cfg.JWTSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL),
		log:  log,
		smsStub: true,
	}
}

type SendCodeRequest struct {
	Phone string `json:"phone"`
}

type SendCodeResponse struct {
	Success bool   `json:"success"`
	Message string `json:"message"`
	DevCode string `json:"dev_code,omitempty"`
}

type VerifyCodeRequest struct {
	Phone      string `json:"phone"`
	Code       string `json:"code"`
	DeviceName string `json:"device_name"`
}

type AuthResponse struct {
	User         UserInfo                  `json:"user"`
	Tokens       *sharedauth.TokenPair     `json:"tokens"`
	IsNewUser    bool                      `json:"is_new_user"`
}

type UserInfo struct {
	ID                uuid.UUID `json:"id"`
	Phone             string    `json:"phone,omitempty"`
	DisplayName       string    `json:"display_name"`
	Username          *string   `json:"username,omitempty"`
	AvatarURL         *string   `json:"avatar_url,omitempty"`
	VerificationLevel int       `json:"verification_level"`
}

func (s *AuthService) SendCode(ctx context.Context, req SendCodeRequest) (*SendCodeResponse, error) {
	phone, err := repository.NormalizePhone(req.Phone)
	if err != nil {
		return nil, fmt.Errorf("invalid phone: %w", err)
	}

	code, err := generateCode(6)
	if err != nil {
		return nil, err
	}

	if err := s.repo.CreateVerificationCode(ctx, phone, code, 5*time.Minute); err != nil {
		return nil, err
	}

	s.log.Info("verification code sent", zap.String("phone", maskPhone(phone)))

	resp := &SendCodeResponse{
		Success: true,
		Message: "Код отправлен",
	}
	if s.smsStub {
		resp.DevCode = code
	}
	return resp, nil
}

func (s *AuthService) VerifyCode(ctx context.Context, req VerifyCodeRequest) (*AuthResponse, error) {
	phone, err := repository.NormalizePhone(req.Phone)
	if err != nil {
		return nil, fmt.Errorf("invalid phone: %w", err)
	}

	ok, err := s.repo.VerifyCode(ctx, phone, req.Code)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, fmt.Errorf("invalid or expired code")
	}

	user, err := s.repo.FindByPhone(ctx, phone)
	isNew := false
	if err != nil {
		user, err = s.repo.CreateUser(ctx, phone, "Пользователь")
		if err != nil {
			return nil, err
		}
		isNew = true
	}

	deviceName := req.DeviceName
	if deviceName == "" {
		deviceName = "Unknown Device"
	}
	deviceID, err := s.repo.CreateDevice(ctx, user.ID, deviceName, 0)
	if err != nil {
		return nil, err
	}

	tokens, err := s.jwt.GeneratePair(user.ID, deviceID)
	if err != nil {
		return nil, err
	}

	_ = s.repo.SaveSession(ctx, user.ID, deviceID, tokens.RefreshToken, time.Now().Add(720*time.Hour))
	uid := user.ID
	s.repo.LogAudit(ctx, &uid, "auth.login", "user", &user.ID)

	return &AuthResponse{
		User:      *userToInfo(user),
		Tokens:    tokens,
		IsNewUser: isNew,
	}, nil
}

func generateCode(length int) (string, error) {
	const digits = "0123456789"
	code := make([]byte, length)
	for i := range code {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(len(digits))))
		if err != nil {
			return "", err
		}
		code[i] = digits[n.Int64()]
	}
	return string(code), nil
}

func maskPhone(phone string) string {
	if len(phone) < 6 {
		return "***"
	}
	return phone[:4] + "****" + phone[len(phone)-2:]
}
