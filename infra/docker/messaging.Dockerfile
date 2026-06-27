FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY packages/shared /app/packages/shared
COPY services/messaging /app/services/messaging
WORKDIR /app/services/messaging
RUN go mod download
RUN CGO_ENABLED=0 GOOS=linux go build -o /messaging ./cmd/messaging

FROM alpine:3.20
RUN apk --no-cache add ca-certificates
COPY --from=builder /messaging /messaging
EXPOSE 8082
CMD ["/messaging"]
