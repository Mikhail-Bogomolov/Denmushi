FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY packages/shared /app/packages/shared
COPY services/gateway /app/services/gateway
WORKDIR /app/services/gateway
RUN go mod download
RUN CGO_ENABLED=0 GOOS=linux go build -o /gateway ./cmd/gateway

FROM alpine:3.20
RUN apk --no-cache add ca-certificates
COPY --from=builder /gateway /gateway
EXPOSE 8080
CMD ["/gateway"]
