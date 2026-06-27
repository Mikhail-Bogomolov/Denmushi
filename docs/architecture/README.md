# Архитектура Denmushi

## Обзор

Denmushi — микросервисный мессенджер с гибридной моделью шифрования:

- **Обычные чаты**: TLS 1.3 + серверное шифрование (at-rest), метаданные доступны для СОРМ
- **Доверенные круги**: E2EE (Signal Protocol), минимальные метаданные на сервере

```
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│   Flutter   │  │  React PWA  │  │   Tauri     │
│   Mobile    │  │    Web      │  │  Desktop    │
└──────┬──────┘  └──────┬──────┘  └──────┬──────┘
       │                │                │
       └────────────────┼────────────────┘
                        │ HTTPS / WSS
              ┌─────────▼─────────┐
              │     Gateway       │
              │  (API + WebSocket)│
              └─────────┬─────────┘
         ┌──────────────┼──────────────┐
         │              │              │
   ┌─────▼─────┐ ┌─────▼─────┐ ┌─────▼─────┐
   │   Auth    │ │ Messaging │ │   Media   │
   │  Service  │ │  Service  │ │  Service  │
   └─────┬─────┘ └─────┬─────┘ └─────┬─────┘
         │              │              │
   ┌─────▼─────┐ ┌─────▼─────┐ ┌─────▼─────┐
   │ PostgreSQL│ │ ScyllaDB  │ │    S3     │
   │ (metadata)│ │ (messages)│ │  (files)  │
   └───────────┘ └───────────┘ └───────────┘
                        │
              ┌─────────▼─────────┐
              │  Redis + NATS     │
              │ (cache + events)  │
              └───────────────────┘
```

## Сервисы

| Сервис | Порт | Ответственность |
|--------|------|-----------------|
| gateway | 8080 | API Gateway, WebSocket, reverse proxy |
| auth | 8081 | Регистрация, SMS, JWT, 2FA, ЕСИА |
| messaging | 8082 | Чаты, сообщения, typing, presence |
| media | 8083 | Загрузка файлов, S3 (планируется) |
| calls | 8084 | WebRTC SFU (планируется) |
| trust | 8085 | Доверенный круг, ЭЦП (планируется) |

## Хранение данных

- **PostgreSQL**: пользователи, чаты, членство, сессии, аудит
- **ScyllaDB**: сообщения, реакции, read receipts, inbox
- **Redis**: кэш, pub/sub для real-time, typing indicators
- **S3 (MinIO/Yandex Cloud)**: медиафайлы

## Real-time

1. Клиент подключается к Gateway через WebSocket (`/ws?token=JWT`)
2. Messaging service публикует события в Redis Pub/Sub (`chat:{id}`)
3. Gateway подписан на каналы и рассылает клиентам

## Безопасность

- JWT access token (15 мин) + refresh token (30 дней)
- Multi-device с привязкой к device_id
- Audit log для compliance
- Rate limiting (планируется на gateway)

## Масштабирование

- Gateway: stateless, горизонтальное масштабирование за load balancer
- Messaging: sharding ScyllaDB по chat_id
- Redis: Redis Cluster для HA
- Kubernetes HPA по CPU/memory

## Соответствие РФ

- Все данные (кроме E2EE-контента) — только на территории РФ
- СОРМ-совместимость для обычных чатов
- Audit log для официальных запросов
- Реестр российского ПО (планируется)

См. также: [ADR](adr/)
