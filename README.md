# Denmushi

Кросс-платформенный мессенджер с акцентом на доверие, приватность и соответствие законодательству РФ.

## Особенности

- Личные, групповые чаты и каналы
- «Доверенный круг» с E2EE (Signal Protocol)
- Официальные сообщения с ЭЦП
- Trust Dashboard
- Голосовые и видеозвонки
- AI-ассистент «Доверенный»
- Mesh-доставка через **Bluetooth (Denmushi Mesh)** — без интернета между устройствами рядом

## Архитектура

```
apps/
  mobile/     — Flutter (Android, iOS)
  web/        — React + TypeScript (PWA)
  desktop/    — Tauri (планируется)
services/
  gateway/    — API Gateway, WebSocket
  auth/       — Регистрация, SMS, ЕСИА, 2FA
  messaging/  — Чаты, каналы, доставка
packages/
  proto/      — gRPC/Protobuf контракты
  shared/     — Общие Go-библиотеки
infra/
  docker/     — Dockerfile'ы
  k8s/        — Kubernetes манифесты
docs/
  architecture/
  api/
```

## Быстрый старт

### Требования

- Docker & Docker Compose
- Go 1.22+
- Node.js 20+
- Flutter 3.19+ (для мобильного клиента)

### Локальная разработка

```bash
# Поднять инфраструктуру
docker compose up -d

# Все сервисы + веб в одном терминале (Windows: .\scripts\dev.ps1)
npm install          # один раз в корне проекта
npm run dev

# Или по отдельности:
make run-gateway
make run-auth
make run-messaging
cd apps/web && npm install && npm run dev
```

### Переменные окружения

Скопируйте `.env.example` в `.env` и заполните значения.

## Стек

| Слой | Технологии |
|------|-----------|
| Backend | Go, PostgreSQL, ScyllaDB, Redis, NATS |
| Mobile | Flutter |
| Web | React, TypeScript, Vite |
| Desktop | Tauri (планируется) |
| Infra | Kubernetes, Prometheus, Grafana |

## Дизайн

- Основной цвет: `#003087`
- Акцент: `#00A651`
- Шрифт: Inter
- Тёмная тема по умолчанию

## Документация

- [Denmushi Mesh (Bluetooth)](docs/architecture/mesh-bluetooth.md)
- [Архитектура](docs/architecture/README.md)
- [API](docs/api/README.md)
- [ADR](docs/architecture/adr/)

## Лицензия

Клиентские приложения — open source (MIT).
Серверная часть — частично закрытая.
