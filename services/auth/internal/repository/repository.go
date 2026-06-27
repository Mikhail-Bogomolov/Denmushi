package repository

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type User struct {
	ID                uuid.UUID
	Phone             *string
	Email             *string
	PasswordHash      *string
	DisplayName       string
	AvatarURL         *string
	Username          *string
	VerificationLevel int
	TOTPEnabled       bool
}

type Repository struct {
	pool *pgxpool.Pool
}

func New(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func (r *Repository) CreateVerificationCode(ctx context.Context, phone, code string, ttl time.Duration) error {
	hash := sha256.Sum256([]byte(code))
	_, err := r.pool.Exec(ctx,
		`INSERT INTO verification_codes (phone, code_hash, expires_at) VALUES ($1, $2, $3)`,
		phone, hex.EncodeToString(hash[:]), time.Now().Add(ttl),
	)
	return err
}

func (r *Repository) VerifyCode(ctx context.Context, phone, code string) (bool, error) {
	hash := sha256.Sum256([]byte(code))
	var id uuid.UUID
	err := r.pool.QueryRow(ctx,
		`SELECT id FROM verification_codes
		 WHERE phone = $1 AND code_hash = $2 AND expires_at > NOW() AND attempts < 5
		 ORDER BY created_at DESC LIMIT 1`,
		phone, hex.EncodeToString(hash[:]),
	).Scan(&id)
	if err != nil {
		return false, nil
	}
	_, _ = r.pool.Exec(ctx, `DELETE FROM verification_codes WHERE phone = $1`, phone)
	return true, nil
}

func (r *Repository) FindByPhone(ctx context.Context, phone string) (*User, error) {
	return r.scanUser(r.pool.QueryRow(ctx,
		`SELECT id, phone, email, password_hash, display_name, avatar_url, username, verification_level, totp_enabled
		 FROM users WHERE phone = $1`, phone,
	))
}

func (r *Repository) FindByID(ctx context.Context, id uuid.UUID) (*User, error) {
	return r.scanUser(r.pool.QueryRow(ctx,
		`SELECT id, phone, email, password_hash, display_name, avatar_url, username, verification_level, totp_enabled
		 FROM users WHERE id = $1`, id,
	))
}

func (r *Repository) FindByUsername(ctx context.Context, username string) (*User, error) {
	return r.scanUser(r.pool.QueryRow(ctx,
		`SELECT id, phone, email, password_hash, display_name, avatar_url, username, verification_level, totp_enabled
		 FROM users WHERE username = $1`, username,
	))
}

func (r *Repository) scanUser(row interface {
	Scan(dest ...any) error
}) (*User, error) {
	u := &User{}
	err := row.Scan(&u.ID, &u.Phone, &u.Email, &u.PasswordHash, &u.DisplayName, &u.AvatarURL, &u.Username, &u.VerificationLevel, &u.TOTPEnabled)
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *Repository) CreateUser(ctx context.Context, phone, displayName string) (*User, error) {
	u := &User{ID: uuid.New(), DisplayName: displayName, VerificationLevel: 1}
	u.Phone = &phone
	_, err := r.pool.Exec(ctx,
		`INSERT INTO users (id, phone, display_name, verification_level) VALUES ($1, $2, $3, 1)`,
		u.ID, phone, displayName,
	)
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *Repository) UpdateProfile(ctx context.Context, id uuid.UUID, displayName string, username, avatarURL *string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE users SET display_name = $2, username = $3, avatar_url = $4, updated_at = NOW() WHERE id = $1`,
		id, displayName, username, avatarURL,
	)
	return err
}

func (r *Repository) IsUsernameTaken(ctx context.Context, username string, excludeID uuid.UUID) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM users WHERE username = $1 AND id != $2)`,
		username, excludeID,
	).Scan(&exists)
	return exists, err
}

func (r *Repository) SearchByUsername(ctx context.Context, query string, limit int) ([]User, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, phone, email, password_hash, display_name, avatar_url, username, verification_level, totp_enabled
		 FROM users
		 WHERE username IS NOT NULL AND username ILIKE $1 || '%'
		 ORDER BY username
		 LIMIT $2`,
		query, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []User
	for rows.Next() {
		var u User
		if err := rows.Scan(&u.ID, &u.Phone, &u.Email, &u.PasswordHash, &u.DisplayName, &u.AvatarURL, &u.Username, &u.VerificationLevel, &u.TOTPEnabled); err != nil {
			return nil, err
		}
		users = append(users, u)
	}
	return users, nil
}

func (r *Repository) DeleteUser(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM users WHERE id = $1`, id)
	return err
}

func (r *Repository) CreateDevice(ctx context.Context, userID uuid.UUID, name string, deviceType int) (uuid.UUID, error) {
	id := uuid.New()
	_, err := r.pool.Exec(ctx,
		`INSERT INTO devices (id, user_id, device_name, device_type, is_primary)
		 VALUES ($1, $2, $3, $4, NOT EXISTS(SELECT 1 FROM devices WHERE user_id = $2))`,
		id, userID, name, deviceType,
	)
	return id, err
}

func (r *Repository) SaveSession(ctx context.Context, userID, deviceID uuid.UUID, refreshToken string, expiresAt time.Time) error {
	hash := sha256.Sum256([]byte(refreshToken))
	_, err := r.pool.Exec(ctx,
		`INSERT INTO sessions (user_id, device_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
		userID, deviceID, hex.EncodeToString(hash[:]), expiresAt,
	)
	return err
}

func (r *Repository) LogAudit(ctx context.Context, userID *uuid.UUID, action, resourceType string, resourceID *uuid.UUID) {
	_, _ = r.pool.Exec(ctx,
		`INSERT INTO audit_log (user_id, action, resource_type, resource_id) VALUES ($1, $2, $3, $4)`,
		userID, action, resourceType, resourceID,
	)
}

func NormalizePhone(phone string) (string, error) {
	if len(phone) < 10 {
		return "", fmt.Errorf("invalid phone number")
	}
	if phone[0] == '+' {
		return phone, nil
	}
	if phone[0] == '8' && len(phone) == 11 {
		return "+7" + phone[1:], nil
	}
	if len(phone) == 10 {
		return "+7" + phone, nil
	}
	return "+" + phone, nil
}
