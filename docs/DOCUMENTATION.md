# Документация AgatCeramic

Карта документации AgatCeramic и правила оформления Markdown.

## Стиль Markdown

Основной язык проектной документации — русский. Идентификаторы, команды, имена файлов и
устоявшиеся технические термины вроде `OpenAPI` и `CI` сохраняют оригинальное написание.

- Один заголовок `#` на файл. Основные разделы начинаются с `##`, вложенные — с `###`.
  Между заголовками, абзацами, списками, таблицами и блоками кода оставляется пустая строка.
- Для действий, которые выполняются по порядку, применяется нумерованный список. Для
  перечислений — маркер `-`. Таблицы предназначены для справочных данных и сравнений.
- Даты в записях и отчётах приводятся в формате `ГГГГ-ММ-ДД`. Команды и идентификаторы
  выделяются обратными кавычками. Многострочные команды оформляются блоком кода с указанием языка.
- Ссылки на файлы репозитория указываются относительно документа. При изменении заголовка
  проверяются ссылки на него. Контракты, схемы данных и правила ссылаются на свои основные источники.

## Канонические источники

| Тема | Канонический источник | Что не должно его дублировать |
| --- | --- | --- |
| Обзор и границы проекта | [`../README.md`](../README.md) | бизнес-правила, data schema, endpoint schemas |
| Реализованные возможности и текущие ограничения | [`CURRENT_STATE.md`](CURRENT_STATE.md) | датированные результаты проверок и roadmap |
| Требования | [`REQUIREMENTS.md`](REQUIREMENTS.md) | техническая реализация и текущий status |
| Границы приложений и архитектурные слои | [`ARCHITECTURE.md`](ARCHITECTURE.md) | подробные таблицы БД, HTTP schemas и результаты замеров |
| Правила разработки Backend, Admin и Client | [`backend/AGENTS.md`](../backend/AGENTS.md), [`frontend/admin/AGENTS.md`](../frontend/admin/AGENTS.md), [`frontend/client/AGENTS.md`](../frontend/client/AGENTS.md) | общие требования проекта из корневого [`AGENTS.md`](../AGENTS.md) |
| Данные и lifecycle schema | [`DATABASE.md`](DATABASE.md) | миграционный журнал и API examples |
| Retention, ПДн и уничтожение | [`PERSONAL_DATA_LIFECYCLE.md`](PERSONAL_DATA_LIFECYCLE.md) | сроки в feature guides и task history |
| Машинный API contract | [`openapi.json`](openapi.json) | human-readable explanation каждого поля |
| API guide и нетривиальные правила | [`API.md`](API.md) | полные повторные schemas OpenAPI |
| История версий и порядок перехода OpenAPI | [План миграции](OPENAPI_MIGRATION_PLAN.md) | сводки версий без шагов перехода |
| Environment и эксплуатационная навигация | [`OPERATIONS.md`](OPERATIONS.md) | секреты, runtime commands и CI details в README |
| Обязательные CI-проверки и локальное воспроизведение | [`CI.md`](CI.md) и [workflow-файлы](../.github/workflows) | статусы запусков, датированные результаты проверок |
| Архитектурные решения | [`DECISIONS.md`](DECISIONS.md) | повтор решений в task history |
| Будущий roadmap | [`../tasks/TODO.md`](../tasks/TODO.md) | completed-task history |
| Текущая работа | [`../tasks/IN_PROGRESS.md`](../tasks/IN_PROGRESS.md) | roadmap и завершённые результаты |
| Завершённые работы | [`../tasks/DONE.md`](../tasks/DONE.md) | requirements и canonical design rules |
| Проверка качества кода и независимое ревью | [`CODE_QUALITY_REVIEW.md`](CODE_QUALITY_REVIEW.md) | копии порогов и регламента в задачах и отчётах |
| UI implementation/review standard | [`UI_DESIGN_REVIEW.md`](UI_DESIGN_REVIEW.md) | screen-specific business requirements |
| Admin Seller UI-kit и токены | [`src/components/ui`](../frontend/admin/src/components/ui), [`src/styles/tokens.css`](../frontend/admin/src/styles/tokens.css), [`ADMIN_SELLER_REDESIGN_PLAN.md`](ADMIN_SELLER_REDESIGN_PLAN.md) | копии токенов и primitives в feature guides |
| Client visual tokens and patterns | [`CLIENT_UI_KIT.md`](CLIENT_UI_KIT.md) | demo content from [`exampleSite.html`](../exampleSite.html) |
| Результаты визуальной приёмки | [Журнал визуальных проверок](../design-qa.md) | действующие правила UI-kit |

`DATABASE_RECOVERY_2026-09-03.md` — recovery runbook инцидента; его актуальные постоянные
правила должны ссылаться на канонические operations documents, а не копироваться в новые документы.

## Задачи

1. Запланированная работа записывается в [TODO](../tasks/TODO.md) в разделе соответствующего этапа.
2. При начале работы запись переносится в [IN_PROGRESS](../tasks/IN_PROGRESS.md). В ней фиксируется
   текущий результат, открытый шаг или причина приостановки, если эти сведения известны.
3. После завершения запись переносится в [DONE](../tasks/DONE.md). В неё добавляются фактический
   результат, известная дата, пройденные проверки, ограничения и ссылки на материалы.
   Для изменений кода указать [итог проверки качества](CODE_QUALITY_REVIEW.md#решение-по-замечаниям-и-закрытие-задачи).
   Для интерфейса отдельно указать результат UI Design Guard.

В каждом журнале задача получает заголовок `### TASK-XXX — Название` под своим разделом `##`.
Для работ без идентификатора используется название. Поля записи оформляются списком
в виде `- **Дата завершения.** 2026-12-03` или `- **Результат.** Описание`.
В пределах одного этапа задачи с одинаковым приоритетом идут по номеру, если порядок не задан
зависимостями. Датированные уточнения сохраняются вместе с их результатами и проверками.

## Отчёты и планы

- Отчёты об изменениях идут от контекста к изменениям, проверкам и оставшимся ограничениям.
  Список затронутых файлов и связанные материалы размещаются после описания результата.
- Исторические аудиты `*_AUDIT.md`, базовые замеры и отчёты о восстановлении сохраняют
  результаты на дату проверки. Действующее состояние и обязательные проверки описаны в
  [CURRENT_STATE.md](CURRENT_STATE.md) и [CI.md](CI.md).
- Планы реализации и согласованные спецификации находятся в [docs/superpowers](superpowers).
  В планах последовательность работ и отметки выполнения сохраняются. Результаты завершённой
  работы попадают в журнал задач, а действующие правила — в соответствующий справочник.

## Правила изменений

1. При изменении публичного API одновременно обновляются `openapi.json` и, если правило
   нетривиально для интегратора, `API.md`.
2. При изменении схемы или data lifecycle обновляется `DATABASE.md`; migration file сам
   остаётся техническим доказательством, а не документацией решения.
3. Решение с долгосрочным компромиссом фиксируется в `DECISIONS.md` по шаблону ADR.
4. Новый operational procedure создаётся по шаблону runbook и добавляется в `OPERATIONS.md`.
5. Новая задача или ADR начинается с соответствующего шаблона из `docs/templates/`.

## Проверка

Внутренние Markdown-ссылки и отсутствие запрещённых tracked artifacts проверяются локально и в CI:

```bash
python3 scripts/check-repository-hygiene.py
```

Проверка отклоняет несуществующие и выходящие за пределы репозитория относительные ссылки,
несуществующие Markdown anchors, а также tracked dependency/build/test/editor/runtime outputs.
Database dumps дополнительно проверяются по всем Git refs отдельным security guard.

## Шаблоны

- [`templates/TASK.md`](templates/TASK.md)
- [`templates/ADR.md`](templates/ADR.md)
- [`templates/RUNBOOK.md`](templates/RUNBOOK.md)
- [`templates/AUDIT.md`](templates/AUDIT.md)
