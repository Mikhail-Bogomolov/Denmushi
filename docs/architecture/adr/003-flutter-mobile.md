# ADR-003: Flutter for Mobile

## Status
Accepted

## Context
Нужны Android + iOS с единой кодовой базой и быстрым time-to-market.

## Decision
Flutter 3.x для мобильных клиентов.

## Alternatives Considered
- Native (Kotlin + Swift) — дольше разработка
- React Native — хуже performance для real-time

## Consequences
- Единая кодовая база для обеих платформ
- Зависимость от Flutter ecosystem
- Desktop через Tauri отдельно (не Flutter Desktop)
