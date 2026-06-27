# Denmushi API

Документация API мессенджера Denmushi.

## Спецификация

- [OpenAPI 3.1](openapi.yaml) — полная спецификация REST API

## Базовый URL

```
http://localhost:8080/api/v1   # development
https://api.denmushi.ru/api/v1 # production (планируется)
```

## Аутентификация

Все защищённые эндпоинты требуют JWT в заголовке:

```
Authorization: Bearer <access_token>
```

## WebSocket

```
ws://localhost:8080/ws?token=<access_token>
```

События:
- `new_message` — новое сообщение в чате
- `typing` — пользователь печатает
- `ping` / `pong` — keepalive

## Коды ошибок

| Code | HTTP | Описание |
|------|------|----------|
| BAD_REQUEST | 400 | Невалидный запрос |
| UNAUTHORIZED | 401 | Нет или невалидный токен |
| FORBIDDEN | 403 | Нет доступа к ресурсу |
| SEND_CODE_FAILED | 400 | Ошибка отправки SMS |
| VERIFY_FAILED | 401 | Неверный код |
