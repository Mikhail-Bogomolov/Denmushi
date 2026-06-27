module github.com/denmushi/denmushi/services/messaging

go 1.22

require (
	github.com/denmushi/denmushi/packages/shared v0.0.0
	github.com/google/uuid v1.6.0
	github.com/jackc/pgx/v5 v5.7.1
	github.com/redis/go-redis/v9 v9.7.0
	go.uber.org/zap v1.27.0
)

replace github.com/denmushi/denmushi/packages/shared => ../../packages/shared
