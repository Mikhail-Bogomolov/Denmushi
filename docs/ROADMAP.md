# Roadmap Denmushi

## Фаза 0 — Подготовка ✅ (текущая)

- [x] Monorepo структура
- [x] Docker Compose (PostgreSQL, ScyllaDB, Redis, NATS, MinIO)
- [x] Backend scaffold (gateway, auth, messaging)
- [x] Web PWA scaffold (React + TypeScript)
- [x] Mobile scaffold (Flutter)
- [x] OpenAPI спецификация
- [x] Protobuf контракты
- [x] K8s манифесты
- [x] CI/CD pipeline
- [x] Архитектурная документация + ADR
- [x] Design tokens

## Фаза 1 — MVP Core (10–12 нед.)

- [ ] SMS-провайдер (реальный, не stub)
- [ ] Email + пароль регистрация
- [ ] Refresh token rotation
- [ ] ScyllaDB для сообщений (сейчас Redis cache)
- [ ] Медиа-загрузка (S3/MinIO)
- [ ] Push-уведомления (FCM/APNs)
- [ ] Поиск по чатам
- [ ] Папки чатов
- [ ] Реакции, цитирование, пересылка
- [ ] Presence (онлайн, typing, last seen)

## Фаза 2 — Trust (8–10 нед.)

- [ ] Доверенный круг + E2EE (Signal Protocol)
- [ ] ЕСИА / Госуслуги интеграция
- [ ] ЭЦП сообщения (КриптоПро)
- [ ] Trust Dashboard (полный)
- [ ] Родительский контроль
- [ ] Экспорт в PDF с ЭЦП

## Фаза 3 — Расширение (6–8 нед.)

- [ ] Голосовые/видеозвонки (WebRTC)
- [ ] AI-ассистент «Доверенный»
- [ ] Mesh-доставка (локальная сеть)
- [ ] Оффлайн-режим
- [ ] Desktop (Tauri)
- [ ] Боты и публичный API

## Фаза 4 — Релиз (4 нед.)

- [ ] Нагрузочное тестирование (5M MAU)
- [ ] Penetration testing
- [ ] Бета (5000+ пользователей)
- [ ] Реестр российского ПО
- [ ] СОРМ-интеграция
