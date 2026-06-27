# ADR-001: Monorepo Structure

## Status
Accepted

## Context
Нужна единая кодовая база для backend (Go), web (React), mobile (Flutter) с общими контрактами.

## Decision
Monorepo с разделением:
- `apps/` — клиентские приложения
- `services/` — backend микросервисы
- `packages/` — общие библиотеки и proto
- `infra/` — Docker, K8s, Terraform

## Consequences
- Единый CI/CD pipeline
- Проще синхронизировать API-контракты
- Больший размер репозитория
