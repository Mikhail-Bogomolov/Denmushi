package config

import (
	"os"
	"strconv"
	"time"
)

type Config struct {
	PostgresHost     string
	PostgresPort     int
	PostgresUser     string
	PostgresPassword string
	PostgresDB       string
	RedisURL         string
	NATSURL          string
	JWTSecret        string
	JWTAccessTTL     time.Duration
	JWTRefreshTTL    time.Duration
	Port             int
}

func Load(servicePort int) *Config {
	accessTTL, _ := time.ParseDuration(getEnv("JWT_ACCESS_TTL", "15m"))
	refreshTTL, _ := time.ParseDuration(getEnv("JWT_REFRESH_TTL", "720h"))
	pgPort, _ := strconv.Atoi(getEnv("POSTGRES_PORT", "5432"))

	return &Config{
		PostgresHost:     getEnv("POSTGRES_HOST", "localhost"),
		PostgresPort:     pgPort,
		PostgresUser:     getEnv("POSTGRES_USER", "denmushi"),
		PostgresPassword: getEnv("POSTGRES_PASSWORD", "denmushi_dev"),
		PostgresDB:       getEnv("POSTGRES_DB", "denmushi"),
		RedisURL:         getEnv("REDIS_URL", "redis://localhost:6379"),
		NATSURL:          getEnv("NATS_URL", "nats://localhost:4222"),
		JWTSecret:        getEnv("JWT_SECRET", "dev-secret-change-in-production"),
		JWTAccessTTL:     accessTTL,
		JWTRefreshTTL:    refreshTTL,
		Port:             servicePort,
	}
}

func (c *Config) PostgresDSN() string {
	return "postgres://" + c.PostgresUser + ":" + c.PostgresPassword +
		"@" + c.PostgresHost + ":" + strconv.Itoa(c.PostgresPort) + "/" + c.PostgresDB + "?sslmode=disable"
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
