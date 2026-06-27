package auth

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestJWTGenerateAndValidate(t *testing.T) {
	mgr := NewJWTManager("test-secret-key-for-jwt", 15*time.Minute, 720*time.Hour)
	userID := uuid.New()
	deviceID := uuid.New()

	pair, err := mgr.GeneratePair(userID, deviceID)
	if err != nil {
		t.Fatalf("GeneratePair failed: %v", err)
	}
	if pair.AccessToken == "" || pair.RefreshToken == "" {
		t.Fatal("tokens should not be empty")
	}

	claims, err := mgr.Validate(pair.AccessToken)
	if err != nil {
		t.Fatalf("Validate failed: %v", err)
	}
	if claims.UserID != userID {
		t.Errorf("expected userID %s, got %s", userID, claims.UserID)
	}
	if claims.DeviceID != deviceID {
		t.Errorf("expected deviceID %s, got %s", deviceID, claims.DeviceID)
	}
}

func TestJWTInvalidToken(t *testing.T) {
	mgr := NewJWTManager("test-secret", 15*time.Minute, 720*time.Hour)
	_, err := mgr.Validate("invalid.token.here")
	if err == nil {
		t.Fatal("expected error for invalid token")
	}
}
