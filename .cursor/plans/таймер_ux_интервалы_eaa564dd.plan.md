---
name: Таймер UX интервалы
overview: Переработать таймер под быстрый старт/стоп без захода в форму, иконки в шапке, бегущий тикет в списке с синим фоном, старт на существующем тикете и несколько временных отрезков на один тикет.
todos:
  - id: decisions-intervals
    content: 'Обновить DECISIONS: тихий стоп, список вместо баннера, мультиинтервалы, денорм. поля тикета'
    status: completed
  - id: schema-intervals
    content: Таблица ticket_intervals, intervalId в active_timer, миграция данных, убрать tickets.start/finish
    status: completed
  - id: repo-timer-intervals
    content: intervals.ts + startTimer/startTimerOnTicket/stopTimer + aggregates; тесты сумм
    status: completed
  - id: ui-header-list
    content: Иконки play/pause, тихий стоп, подсветка в списке, удалить баннер и stop-screen
    status: completed
  - id: ui-form-intervals
    content: 'Форма: Старт/Стоп на тикете, список отрезков, запись в intervals вместо start/finish на тикете'
    status: completed
  - id: checks-docs
    content: tsc/lint/test; BACKLOG/ROADMAP; сценарии приёмки
    status: completed
isProject: false
---

# Таймер UX + мультиинтервалы

Пересмотр решений M2 (п. 13–15, 45 в [`.dev/DECISIONS.md`](.dev/DECISIONS.md)): стоп без экрана, тикет виден в списке на ходу, у тикета несколько отрезков.

## Целевое поведение

```mermaid
flowchart LR
  headerStart[Header play] --> newTicket[New ticket + open interval]
  ticketStart[Ticket form play] --> openInterval[Open interval on ticket]
  newTicket --> running[Ticket in list blue bg]
  openInterval --> running
  headerStop[Header pause icon] --> silentStop[Close interval + clear timer]
  silentStop --> list[Stay on list]
  list --> headerStart
```

- **Шапка:** иконки play / (elapsed + pause). Старт и стоп **не** навигируют в тикет.
- **Стоп:** сразу `finish = now`, `accountingMinutes` отрезка = физический интервал (если было 0), пересчёт суммы на тикете, очистка `active_timer`, остаёмся где были.
- **Список:** убрать [`TimerRestoreBanner`](src/components/TimerRestoreBanner.tsx). Бегущий тикет в обычном списке с фоном как у текущего баннера (`#eff6ff`). Тап открывает тикет как обычно.
- **Форма тикета:** кнопка Старт/Стоп таймера на этом тикете (если другой таймер не занят другим тикетом).
- **Несколько отрезков:** повторный Старт на том же тикете добавляет новый открытый отрезок.

## Модель данных

Новая таблица `ticket_intervals`:

| Поле                      | Смысл                                                         |
| ------------------------- | ------------------------------------------------------------- |
| `id`                      | cuid2                                                         |
| `ticketId`                | FK → tickets                                                  |
| `start`                   | UTC ms; для «только дата» — `null`                            |
| `finish`                  | UTC ms; `null` = открытый (идёт таймер)                       |
| `accountingMinutes`       | учтённые минуты отрезка                                       |
| `accountingDate`          | YYYY-MM-DD: из `start`, иначе с тикета при создании date-only |
| `createdAt` / `updatedAt` |                                                               |

`active_timer`: добавить `intervalId` (FK); оставить `ticketId` + `startedAt` для шапки.

На `tickets` поля `start` / `finish` **удаляем** после миграции данных. `accountingMinutes` / `accountingDate` на тикете остаются **денормализацией**:

- `accountingMinutes` = сумма минут по отрезкам (если отрезков нет — 0; для ручного режима «дата» создаётся один date-only отрезок).
- `accountingDate` = дата последнего закрытого отрезка (или единственного date-only); для открытого только отрезка — дата его `start`. Список и дневные итоги пока группируют по тикету как сейчас (мультидневный один тикет в одной секции — ограничение до отчётов по отрезкам; зафиксировать в DECISIONS).

Миграция `drizzle-kit generate`:

1. Создать `ticket_intervals`.
2. Для каждого тикета с `start`/`finish` или с минутами без интервала — одна строка-отрезок.
3. Расширить `active_timer` полем `interval_id` (для уже бегущего таймера — создать/привязать открытый отрезок).
4. Убрать `tickets.start` / `tickets.finish` (через recreate table, как принято в SQLite-миграциях Drizzle).

## Репозиторий

[`src/db/intervals.ts`](src/db/intervals.ts) (новый): CRUD отрезков, `sumMinutesForTicket`, `listIntervalsForTicket`.

[`src/db/activeTimer.ts`](src/db/activeTimer.ts):

- `startTimer()` — новый тикет (`no tag`, минуты 0) + открытый отрезок + `active_timer`; **без** навигации.
- `startTimerOnTicket(ticketId)` — новый открытый отрезок на существующем; ошибка если таймер уже идёт.
- `stopTimer()` — закрыть отрезок, минуты = `physicalMinutes` (если 0), обновить денорм. поля тикета, `clearActiveTimer()`; **без** UI-экрана.
- Удалить `completeTimerTicket` / сценарий `/ticket/stop` как обязательный шаг; файл [`src/app/ticket/stop.tsx`](src/app/ticket/stop.tsx) убрать или оставить редирект на список.
- Отмена открытого отрезка (если нужна в меню): удалить открытый отрезок + clear timer; тикет-заглушку без других отрезков не трогаем (не soft-delete автоматически).

[`src/db/tickets.ts`](src/db/tickets.ts):

- Убрать фильтр «скрывать черновик» (`finish IS NULL`): бегущие тикеты **в списке**.
- `createTicket` / `updateTicket`: режим «дата» пишет/обновляет один date-only отрезок; режим «интервал» в форме — редактирование **набора** отрезков (см. UI) или на первом этапе: форма правит метаданные тикета + список отрезков с возможностью править минуты/границы закрытых; открытый отрезок в форме только read-only + Стоп.
- После изменений отрезков — `recomputeTicketAggregates(ticketId)`.

Утилиты: `recompute` / сумма; тесты на сумму и `formatElapsed` без регрессий.

## UI

1. [`HeaderTimerSlot`](src/components/HeaderTimerSlot.tsx) — Ionicons `play` / `pause` (или `stop`); elapsed рядом; стоп вызывает `stopTimer()`.
2. [`TicketListItem`](src/components/ticket/TicketListItem.tsx) — prop `isRunning` → фон `#eff6ff`; опционально живой elapsed вместо/рядом с минутами.
3. Список — `activeTimerLiveSelect` + подсветка `ticketId`; удалить баннер.
4. [`TicketForm`](src/components/ticket/TicketForm.tsx) — убрать variants `timer-draft` / `timer-stop`; блок «Отрезки» (список); кнопка Старт/Стоп; карусель дата/интервал для **ручного** добавления: «дата» = date-only отрезок, «интервал» = закрытый отрезок с полями старт/финиш (как сейчас по смыслу, но в таблицу intervals).
5. Документы: обновить DECISIONS (заменить п. 13–15, 45), BACKLOG/ROADMAP по таймеру и новой сущности отрезков.

## Порядок работ

1. Зафиксировать решения в DECISIONS.
2. Схема + миграция данных + `intervalId` в active_timer.
3. Репозитории intervals / activeTimer / aggregates; тесты сумм.
4. Тихий стоп + иконки шапки + список с подсветкой.
5. Старт на тикете + UI списка отрезков в форме.
6. Удалить stop-screen / banner / старые draft-helpers.
7. `tsc`, lint, test; ручная проверка сценариев ниже.

## Критерии приёмки

- Play в шапке → тикет появляется в списке (синий), можно сразу Pause → тикет остаётся, минуты ≈ elapsed, Play снова создаёт **новый** тикет.
- Pause не открывает модалку; таймер после Pause не идёт.
- Открыть заглушку → Play → Pause → тот же тикет, два отрезка (после двух циклов) или один после одного.
- Один активный таймер: Play на другом тикете недоступен/ошибка, пока первый не остановлен.
