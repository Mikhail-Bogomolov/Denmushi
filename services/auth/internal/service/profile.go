package service

import (
	"context"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/denmushi/denmushi/services/auth/internal/repository"
	"github.com/google/uuid"
)

var usernameRe = regexp.MustCompile(`^[a-z][a-z0-9_]{2,29}$`)

var allowedAvatars = map[string]bool{
	"🦊": true, "🐱": true, "🐶": true, "🐼": true, "🦁": true, "🐸": true,
	"🦉": true, "🐙": true, "🌸": true, "⚡": true, "🔥": true, "💎": true,
	"⭐": true, "🛡️": true, "🎯": true, "🚀": true,
}

var allowedBeetleVariants = map[string]bool{
	"classic": true, "gold": true, "emerald": true, "cyber": true, "scarab": true,
	"stag": true, "firefly": true, "ruby": true, "shadow": true, "snow": true,
}

func isAllowedAvatar(avatar string) bool {
	if strings.HasPrefix(avatar, "beetle:") {
		return allowedBeetleVariants[strings.TrimPrefix(avatar, "beetle:")]
	}
	return allowedAvatars[avatar]
}

type UpdateProfileRequest struct {
	DisplayName string  `json:"display_name"`
	Username    *string `json:"username"`
	AvatarURL   *string `json:"avatar_url"`
}

func (s *AuthService) GetProfile(ctx context.Context, userID uuid.UUID) (*UserInfo, error) {
	user, err := s.repo.FindByID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("user not found")
	}
	return userToInfo(user), nil
}

func (s *AuthService) UpdateProfile(ctx context.Context, userID uuid.UUID, req UpdateProfileRequest) (*UserInfo, error) {
	user, err := s.repo.FindByID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("user not found")
	}

	displayName := strings.TrimSpace(req.DisplayName)
	if displayName == "" {
		displayName = user.DisplayName
	}
	if utf8.RuneCountInString(displayName) > 100 {
		return nil, fmt.Errorf("имя слишком длинное (макс. 100 символов)")
	}
	if utf8.RuneCountInString(displayName) < 1 {
		return nil, fmt.Errorf("укажите отображаемое имя")
	}

	var username *string
	if req.Username != nil {
		normalized := normalizeUsername(*req.Username)
		if normalized == "" {
			username = nil
		} else {
			if !usernameRe.MatchString(normalized) {
				return nil, fmt.Errorf("имя пользователя: 3–30 символов, латиница, цифры и _, начинается с буквы")
			}
			taken, err := s.repo.IsUsernameTaken(ctx, normalized, userID)
			if err != nil {
				return nil, err
			}
			if taken {
				return nil, fmt.Errorf("имя пользователя уже занято")
			}
			username = &normalized
		}
	} else {
		username = user.Username
	}

	avatarURL := user.AvatarURL
	if req.AvatarURL != nil {
		avatar := strings.TrimSpace(*req.AvatarURL)
		if avatar == "" {
			avatarURL = nil
		} else if !isAllowedAvatar(avatar) {
			return nil, fmt.Errorf("выберите аватар из предложенных")
		} else {
			avatarURL = &avatar
		}
	}

	if err := s.repo.UpdateProfile(ctx, userID, displayName, username, avatarURL); err != nil {
		return nil, err
	}

	updated, err := s.repo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	s.repo.LogAudit(ctx, &userID, "user.profile_update", "user", &userID)
	return userToInfo(updated), nil
}

func (s *AuthService) SearchUsers(ctx context.Context, query string, limit int) ([]UserInfo, error) {
	query = normalizeUsername(strings.TrimPrefix(strings.TrimSpace(query), "@"))
	if len(query) < 2 {
		return []UserInfo{}, nil
	}
	if limit <= 0 || limit > 20 {
		limit = 10
	}
	users, err := s.repo.SearchByUsername(ctx, query, limit)
	if err != nil {
		return nil, err
	}
	result := make([]UserInfo, 0, len(users))
	for _, u := range users {
		result = append(result, *userToInfo(&u))
	}
	return result, nil
}

func (s *AuthService) DeleteAccount(ctx context.Context, userID uuid.UUID) error {
	if err := s.repo.DeleteUser(ctx, userID); err != nil {
		return fmt.Errorf("не удалось удалить аккаунт")
	}
	s.repo.LogAudit(ctx, &userID, "user.delete", "user", &userID)
	return nil
}

func userToInfo(user *repository.User) *UserInfo {
	info := &UserInfo{
		ID:                user.ID,
		DisplayName:       user.DisplayName,
		VerificationLevel: user.VerificationLevel,
		AvatarURL:         user.AvatarURL,
		Username:          user.Username,
	}
	if user.Phone != nil {
		info.Phone = *user.Phone
	}
	return info
}

func normalizeUsername(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = strings.TrimPrefix(s, "@")
	return s
}
