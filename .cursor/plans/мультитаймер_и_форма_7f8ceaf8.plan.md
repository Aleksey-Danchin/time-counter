---
name: Мультитаймер и форма
overview: Несколько таймеров одновременно (по одному на тикет), стоп в шапке только при одном активном, список со счётчиком и стопом в строке, форма тикета на трёх страницах-карусели с модалками отрезков и переименованием в «эффективное время».
todos:
  - id: decisions-multi-timer
    content: 'DECISIONS: multi-timer per app / one per ticket; header pause iff 1; эффективное время'
    status: completed
  - id: sum-durations-util
    content: sumIntervalDurations + Jest; UI copy учтенное→эффективное
    status: completed
  - id: schema-multi-active
    content: active_timer many rows, unique ticketId; migrate; start/stop by ticketId
    status: completed
  - id: ui-header-list-stop
    content: Header pause only if 1 timer; list row elapsed+stop
    status: completed
  - id: interval-modal
    content: IntervalEditorModal; remove inline start/finish from ticket form page
    status: completed
  - id: form-carousel-footer
    content: 3-page carousel form; footer Start+Save; screen title from ticket title
    status: completed
  - id: checks-docs
    content: tsc/lint/test; BACKLOG update
    status: completed
isProject: false
---

# Мультитаймер, отрезки-модалки, карусель формы

## Решения

- Много активных таймеров сразу; **на один тикет — не больше одного**.
- Шапка: **play** всегда (новый тикет + старт). **pause** только если активен ровно один таймер (останавливает его). При 2+ — в шапке только play.
- Список: у бегущего тикета elapsed + кнопка pause в строке; фон `#eff6ff`.
- «Учтенное время» → **«Эффективное время»** (UI и сообщения валидации; колонка БД `accounting_minutes` без rename).
- Старт/финиш только у **отрезка**. В форме тикета — список отрезков; тап / «Добавить» → модалка отрезка.
- Отрезок: режим **sf** (`start`+`finish`) или **d** (дата + duration). Эффективные минуты отрезка хранятся как сейчас (`accounting_minutes`).
- Кнопка у поля эффективного времени **тикета** подставляет сумму длительностей отрезков: `Σ physical(sf) + Σ duration(d)` (для d — `accounting_minutes`; для sf — `physicalMinutes(start,finish)`, открытый sf в сумму не входит или даёт 0). Поле тикета по-прежнему редактируемое; Save пишет meta + это значение (с пересчётом/сохранением денормализации — см. ниже).
- Форма: горизонтальная карусель **без подписей табов**, 3 страницы: (1) заголовок+описание, (2) отрезки + эффективное время тикета, (3) теги. Общий footer: **Старт таймера** (только edit) слева, **Сохранить** справа.
- Заголовок модалки/экрана: `title` тикета, если непустой, иначе «Тикет» / «Новый тикет».

## Модель таймеров

Сейчас [`active_timer`](src/db/schema.ts) — одна строка `id=1`. Меняем на **много строк**:

- PK: `id` text (cuid2) или integer auto; уникальный индекс на `ticketId`.
- Поля: `ticketId`, `intervalId`, `startedAt`.
- Миграция `drizzle-kit generate`: перенести существующую строку (если есть) в новую схему; убрать фиксированный `id=1`.

[`src/db/activeTimer.ts`](src/db/activeTimer.ts):

- `startTimer()` / `startTimerOnTicket(ticketId)` — запрет только если **у этого тикета** уже есть таймер.
- `stopTimer(ticketId)` / `stopTimerByInterval` — стоп конкретного.
- `listActiveTimers()` / live select всех строк.
- Удалить глобальный «уже запущен» для чужих тикетов.

## Список

[`TicketListItem`](src/components/ticket/TicketListItem.tsx): props `onStop?`; справа elapsed + иконка pause (не всплывает в `onPress` строки). [`index.tsx`](<src/app/(tabs)/index.tsx>) передаёт карту `ticketId → startedAt` из live query.

[`HeaderTimerSlot`](src/components/HeaderTimerSlot.tsx): play; pause iff `timers.length === 1`.

## Форма тикета

Разрезать разросшийся [`TicketForm.tsx`](src/components/ticket/TicketForm.tsx):

1. Карусель на 3 страницы (как режим дата/интервал сейчас — paging ScrollView, без лейблов).
2. Убрать верхний блок Старт и встроенный редактор start/finish/карусель режима на главном экране.
3. Страница 2: список отрезков (краткая строка), кнопка «Добавить отрезок», поле «Эффективное время» с join-кнопкой = сумма длительностей (п. выше).
4. Footer sticky: Start (edit + не running) / Stop (если running этот тикет) + Save.
5. Новый [`IntervalEditorModal`](src/components/ticket/IntervalEditorModal.tsx): карусель sf | d, поля, эффективное время отрезка, сохранить/удалить. Create и edit через один компонент.
6. Заголовок экрана: `useLayoutEffect` + `navigation.setOptions({ title })` из текущего `title` state (и для new — «Новый тикет»).

Сохранение тикета: meta + `accountingMinutes` из поля эффективного времени; отрезки сохраняются только из модалки (сразу в БД при OK в модалке) либо черновик в state до общего Save — **выбранный подход: отрезки пишутся сразу при сохранении модалки** (проще с таймером); поле эффективного времени тикета на общем Save. При изменении отрезков join-кнопка показывает актуальный sum; автоподстановка в поле только по нажатию кнопки.

Новый тикет без id: модалка отрезков и таймер недоступны до первого Save **или** создание тикета-заглушки при первом «Добавить отрезок»/старте — **выбрано: на create отрезок задаётся в модалке в памяти и пишется вместе с `createTicket` при Save; Старт на create скрыт** (только после появления ticketId). Для create обязателен хотя бы один отрезок в draft-state или эффективное время > 0 с авто date-отрезком — **минимум один отрезок в draft до Save**, кнопка «Добавить отрезок» на create открывает модалку в память.

## Утилиты и копирайт

- [`intervals.utils.ts`](src/lib/intervals.utils.ts): `sumIntervalDurations(intervals)` = Σ physical(sf) + Σ minutes(d); тесты.
- Подписи ERROR_LABELS / UI: «эффективное время».
- [`.dev/DECISIONS.md`](.dev/DECISIONS.md): заменить «один таймер глобально» на «один на тикет, много глобально»; шапка pause при count===1; термин «эффективное время».

## Порядок

1. DECISIONS + утилита суммы + тесты.
2. Схема/миграция multi `active_timer` + репозиторий.
3. Header + list row stop.
4. `IntervalEditorModal` + упрощение страницы отрезков.
5. Карусель 3 страниц формы, footer Start/Save, title из заголовка.
6. Rename UI; `tsc` / lint / test; BACKLOG.

## Приёмка

- Два play подряд → два синих тикета в списке, у каждого свой elapsed и pause.
- Pause в шапке виден только при одном бегущем.
- На тикете второй Start недоступен, пока первый не остановлен.
- Тап по отрезку / «Добавить» → модалка; в основной форме нет полей старт/финиш.
- Карусель формы: 3 экрана без подписей; Save общий; Start в footer.
- Join у эффективного времени тикета = сумма длительностей отрезков.
- Непустой title → в шапке модалки этот title.
