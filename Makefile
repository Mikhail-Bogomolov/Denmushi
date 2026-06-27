.PHONY: help up down dev run-gateway run-auth run-messaging test lint proto

help:
	@echo "Denmushi development commands:"
	@echo "  make up              - Start infrastructure (Docker)"
	@echo "  make down            - Stop infrastructure"
	@echo "  make dev             - Run all services + web (requires: npm install in root)"
	@echo "  make run-gateway     - Run API gateway"
	@echo "  make run-auth        - Run auth service"
	@echo "  make run-messaging   - Run messaging service"
	@echo "  make test            - Run all Go tests"
	@echo "  make lint            - Run golangci-lint"
	@echo "  make proto           - Generate protobuf code"

up:
	docker compose up -d

down:
	docker compose down

dev:
	npm run dev

run-gateway:
	cd services/gateway && go run ./cmd/gateway

run-auth:
	cd services/auth && go run ./cmd/auth

run-messaging:
	cd services/messaging && go run ./cmd/messaging

test:
	cd packages/shared && go test ./...
	cd services/gateway && go test ./...
	cd services/auth && go test ./...
	cd services/messaging && go test ./...

lint:
	golangci-lint run ./...

proto:
	cd packages/proto && buf generate
