# Denmushi Design Tokens

Общие дизайн-токены для всех клиентских приложений.

## Цвета

| Token | Value | Использование |
|-------|-------|---------------|
| `primary` | `#003087` | Основной бренд, кнопки |
| `accent` | `#00A651` | Акцент, trust-индикаторы |
| `bg` | `#0D1117` | Фон (тёмная тема) |
| `surface` | `#1C2128` | Карточки, панели |
| `text` | `#E6EDF3` | Основной текст |
| `trust` | `#00A651` | Доверенный круг |

## Типографика

- **Шрифт**: Inter (web), Google Fonts (mobile)
- **Заголовки**: 700 weight
- **Тело**: 400-500 weight

## Радиусы

- `sm`: 6px — мелкие элементы
- `md`: 10px — кнопки, инпуты
- `lg`: 16px — карточки
- `full`: 9999px — аватары, бейджи

## Файлы

- `packages/ui-kit/tokens.ts` — TypeScript (web)
- `apps/mobile/lib/theme/app_theme.dart` — Flutter
- `apps/web/src/styles/theme.css` — CSS variables
