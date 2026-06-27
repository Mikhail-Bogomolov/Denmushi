FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY packages/shared /app/packages/shared
COPY services/auth /app/services/auth
WORKDIR /app/services/auth
RUN go mod download
RUN CGO_ENABLED=0 GOOS=linux go build -o /auth ./cmd/auth

FROM alpine:3.20
RUN apk --no-cache add ca-certificates
COPY --from=builder /auth /auth
EXPOSE 8081
CMD ["/auth"]
