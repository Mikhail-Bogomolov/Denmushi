module github.com/denmushi/denmushi/services/gateway

go 1.22

require (
	github.com/denmushi/denmushi/packages/shared v0.0.0
	github.com/gorilla/websocket v1.5.3
	github.com/redis/go-redis/v9 v9.7.0
	go.uber.org/zap v1.27.0
)

replace github.com/denmushi/denmushi/packages/shared => ../../packages/shared
