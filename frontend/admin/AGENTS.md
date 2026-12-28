# AgatCeramic Admin Architecture

Этот файл действует для всего Vue Admin-приложения в `frontend/admin/` и дополняет корневой
`AGENTS.md`. При расхождении правил для Admin-кода приоритет имеют более конкретные инструкции
из этого файла.

## Цель и стек

Admin — Vue 3 SPA на TypeScript, Vite, Vue Router, Pinia и Tailwind CSS. Архитектура должна
оставаться простой для сопровождения, редизайна и расширения. Соблюдать SOLID, DRY, KISS,
разделение ответственности и тестируемость без необоснованных enterprise-абстракций.

Текущий Seller UI-kit и design tokens проекта являются визуальным source of truth. Направление задано
[`docs/ADMIN_SELLER_REDESIGN_PLAN.md`](../../docs/ADMIN_SELLER_REDESIGN_PLAN.md). TailAdmin можно
использовать только как исторический контекст.

Для управления публичными страницами, блоками, общим оформлением и медиа также обязателен
[`docs/CONTENT_WORKSPACE_UX.md`](../../docs/CONTENT_WORKSPACE_UX.md). Он фиксирует согласованную
целевую рабочую область «Контент» и применяется по этапам `TASK-C001`–`TASK-C005`.

Итоговый редактор главной использует типизированные блоки и SEO; старые секционные
UI-входы закрыты. Баннеры/слайдеры редактируются у блока, legacy `section` ведёт к
страницам. Предпросмотр — отдельный feature `content-preview`, встраивающий Nuxt;
Admin не рисует копию сайта и не передаёт черновики/токены через URL или postMessage.
Файлы блока и SEO имеют независимые dirty/busy состояния с общим guard; принятый
discard при смене страницы должен размонтировать старые поля с pending файлами.

Общие редакторы страниц и главной принадлежат `features/pages`: `PageBlocksEditor`,
`PageBodyEditor`, `PageSeoEditor` и композиция `HomePageWorkspace`. Их команды и
состояния для панели действий описаны в `types/editor.types.ts`. `pages` использует
`homepage` только через сервис совместимого API и его типы; обратных импортов нет.
Редакторы контента не принадлежат общему UI-kit.

Выбор страницы, загрузка по URL и команды рабочей области принадлежат
`usePagesWorkspace`, отображение списка — `PagesNavigation`. `PageBlocksEditor`
координирует общий черновик `usePageBlocks`, URL выбранного блока и guard переходов;
`PageBlockList`, `PageSettingsPanel` и `PageSeoPanel` отображают соответствующие секции.
Панели остаются смонтированными между вкладками; состояния файлов блока, вступления
и SEO объединяются только для общих блокировок, сохраняя независимые источники.

## Направление зависимостей

Предпочтительные цепочки:

```text
View/Page -> Feature -> Shared/UI -> Design tokens
Feature component -> Composable -> Feature service -> Backend API
```

- Shared/UI-компоненты не зависят от доменных features.
- Feature может использовать shared composables, utilities, stores и соседний feature только
  через его публично понятный service/type boundary.
- Endpoint URL и raw HTTP принадлежат service-слою. Vue-компоненты не используют `fetch` или
  HTTP-клиент напрямую.

## Route-level views

Файлы в `src/views/` — тонкие route-level композиции. Они могут читать параметры маршрута,
выбирать layout, подключать feature workspace и показывать page-level состояние.

В `views` не размещать:

- доменные DTO и типы;
- endpoint URL или raw HTTP;
- крупные формы и бизнес-логику;
- локальные копии кнопок, полей, select, checkbox, dialog, table, badges, feedback states и
  других существующих UI primitives.

Если route-level экран содержит самостоятельный бизнес-сценарий, его UI и состояние должны
находиться в `src/features/<feature>/`.

## Features

Доменные модули располагаются в `src/features/` и по необходимости содержат:

```text
features/<feature>/
├── components/
├── composables/
├── services/
├── types/
└── validation/
```

- Компоненты отвечают за представление и пользовательские события.
- Composables владеют локальным состоянием, загрузкой, submit-flow и координацией сценария.
- Services инкапсулируют API endpoints и transport mapping.
- Types/DTO не объявляются внутри Vue-файлов, кроме небольших component-only props.
- Validation и нормализация отделяются от visual implementation.
- Большая форма композируется из осмысленных секций; не делить код только ради line count и не
  создавать одноразовые wrapper-компоненты.

## UI-kit и shared components

UI primitives находятся в `src/components/ui/`, сложные недоменные паттерны — в
`src/components/shared/`.

Перед добавлением разметки обязательно проверить существующие `Ui*` и shared-компоненты.
Использовать или расширять их, если паттерн общий. Доменные правила не переносить в UI-kit.

Переходные `Base*`, layout, state, pagination и service re-export adapters удалены в TASK-A030.
Не восстанавливать legacy path: импортировать source-of-truth компонент или feature service
напрямую.

Общий visual change реализуется в UI primitive или design token, а не копируется по страницам.
Native control допустим внутри реализации соответствующего primitive либо для специального
браузерного элемента (`input[type=file]`, `progress`), если общий компонент не оправдан.

## Layouts, состояние и Pinia

- Application shell находится в `src/layouts/` и `src/layouts/components/`; страницы не
  дублируют header/sidebar.
- Pinia используется только для действительно глобального состояния, например текущей сессии и
  permissions.
- Локальное состояние формы или workspace принадлежит feature composable.
- Роли и permissions не хардкодить во frontend; backend остаётся авторитетным источником доступа.

## Стили и design tokens

- Design tokens и глобальные правила находятся в `src/styles/`.
- Не добавлять произвольные повторяющиеся цвета, размеры, радиусы, тени и transitions в feature,
  если значение должно быть глобальным token.
- Component-specific стили могут оставаться рядом с компонентом.
- Соблюдать Seller-визуальный контракт текущего UI-kit: белые поверхности, яркий синий акцент и компактные controls. Прежнюю типографику Nunito/Poppins сохранять по указанию владельца. Размеры и цвета задавать через общие tokens.
- Утверждённые владельцем цвета и визуальные стили зафиксированы: не заменять их по собственной инициативе, в том числе по замечанию accessibility-аудита или UI Design Guard. При конфликте сохранить утверждённую палитру, задокументировать проблему и получить прямое указание владельца до визуальной коррекции. Общее правило проекта находится в корневом `AGENTS.md`.

## Телефоны

Все поля телефонного номера используют `UiInput type="tel"`: код `+7` отображается
автоматически, пользователь вводит 10 цифр без кода страны. Общая маска ввода и
отображения — `+7 (495) 120-45-67`; не создавать локальные копии маски в features.
Использовать `utils/phone.ts`: `formatPhone` для отображения, каноническое значение
`+74951204567` для API, БД и `href="tel:+74951204567"`. Неполный номер блокирует
отправку формы; пустое необязательное поле передаёт `''`/`null` согласно контракту.
В «Настройках сайта» вводится один телефон, API `phones` содержит 0 или 1 значение.
При нескольких старых номерах требуется явный выбор владельца до сохранения;
не удалять дополнительные номера молча. Неоднозначные старые данные сохраняются
для проверки и не должны превращаться в другой номер при форматировании.

## Accessibility и responsive

Каждое UI-изменение проверять по `../../docs/UI_DESIGN_REVIEW.md`.

Минимальный контракт:

- видимый `focus-visible` и управление с клавиатуры;
- label или `aria-label` для controls;
- `role=alert` для ошибок и `role=status` для loading/success/empty;
- dialog focus trap, Escape, безопасный backdrop close и возврат фокуса;
- usable layout без page-level horizontal overflow на 320, 640, 768, 1024 и 1280 px;
- корректные disabled/loading/error/success/empty states и длинный русский контент.

Табличный horizontal scroll допустим только как явная локализованная стратегия внутри table shell.
Для узких list/detail workspace предпочтительны breakpoint-specific cards или stack layout.

## Качество кода Admin

Для всех изменений Admin, включая services и composables без изменений разметки,
действует [проверка качества кода](../../docs/CODE_QUALITY_REVIEW.md).
До реализации найти существующие компоненты, сценарии и тесты. Проверить зависимости
между features, явность props и событий, повторное использование UI-kit и границы API.
В изменённых Vue-файлах отдельно оценить шаблон, стили и `<script setup>`.
Вручную проверить [пороги](../../docs/CODE_QUALITY_REVIEW.md#пороги-для-разбора)
для компонентов, composables и функций TypeScript.

Для асинхронных действий проверять успешный ответ, отказ и повтор. При конкурирующих
запросах вернуть ответы в обратном порядке, включая ошибку старого запроса. Проверить
данные, индикатор загрузки и сообщение об ошибке после закрытия или смены записи.
Для сохранения проверить защиту от повторной отправки и сохранность несохранённых правок.
Существенные изменения после тестов передать независимому Code Quality Guard.

## Порядок изменения Admin UI

1. Изучить существующий feature, `src/components/ui/`, shared-компоненты и design tokens.
2. Сохранить route, permissions, API-contract и видимые состояния.
3. Разместить новую ответственность в правильном слое и не менять несвязанные модули.
4. Выполнить `npm run lint`, `npm run format:check`, `npm run build`, `npm run test:unit` и
   релевантные production E2E/axe проверки.
5. При изменении shared UI, layout или tokens выполнить полный `npm run test:e2e` и visual
   baseline.
6. Пройти проверку кода по разделу выше. Любое UI-изменение дополнительно передать
   независимому UI Design Guard согласно
   `../../docs/UI_DESIGN_REVIEW.md` и устранить blocking findings.

Visual snapshot обновлять только после просмотра и подтверждения намеренного изменения.

## Запрещённые shortcut-решения

- raw HTTP, endpoint URL или SQL-подобная data access логика в Vue-компонентах;
- domain DTO и validation внутри route view;
- новые локальные копии существующих UI primitives;
- shared-компонент, зависящий от products, categories, orders, users или другого feature;
- giant Pinia store для локальной формы;
- скрытие ошибок permissions или попытка заменить backend authorization видимостью controls;
- изменение API-contract без синхронного обновления документации и contract tests.
