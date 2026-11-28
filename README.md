# Time Counter

Android-приложение для учета времени: на что и как тратится время.

Основные сущности:

- **Тикеты**: записи о потраченном времени с обязательными временем учета и тегами. Можно указать старт и финиш, либо только дату учета.
- **Отчеты**: сводка за выбранный период с фильтрацией по тегам, группировкой и экспортом в Markdown или CSV.
- **Таймер**: запуск из шапки приложения, создает тикет с временем старта.

Учтенное время может отличаться от интервала «старт — финиш». Например, рабочий день с 8 до 18, но фактически 3 активных часа.

## Стек

- React Native + Expo (TypeScript), EAS development build
- `expo-sqlite` + Drizzle ORM
- Zustand, expo-router
- Jest (юнит-тесты)

## Структура репозитория

- `docs/`: пользовательская документация
- `.dev/`: документация для разработки
  - `BACKLOG.md`: бэклог по эпикам
  - `ROADMAP.md`: дорожная карта по милестоунам
  - `DECISIONS.md`: зафиксированные решения и открытые вопросы
- `.cursor/rules/`: правила для AI-агента

## Статус

M0 (основа) и M1 (тикеты и базовые теги) реализованы в коде. Следующий милестоун — M2 (таймер).

## Запуск

```bash
npm install
npx expo start
```

Для нативных модулей (`expo-dev-client`, DateTimePicker) нужен development build:

```bash
npx eas-cli@latest build --profile development --platform android
```

Последний development build: https://expo.dev/accounts/alekseydanchin/projects/time-counter/builds/2e87020b-1b70-4119-955d-a1edc45b5ce4

После установки APK на телефон подключитесь к Metro (`npx expo start`) и проверьте: 10 тикетов в режимах «дата» и «интервал», итоги дня совпадают с ручным подсчетом.

## Проверки

```bash
npm test
npx tsc --noEmit
npx expo lint
```
