# CI

GitHub Actions запускает workflow [`ci.yml`](../.github/workflows/ci.yml) для каждого pull request, push в `main` и ручного запуска.

Workflow получает только право `contents: read`. Для OpenAPI tooling, Admin и
Client в шагах `actions/setup-node` закреплён Node 24.19.0.

## Проверки в GitHub Actions

| Job | Проверки |
| --- | --- |
| Repository security | Внутренние Markdown-ссылки и tracked artifacts, проверка database dumps/backups в дереве и publication refs, Gitleaks scan полной истории с маскированием находок |
| Backend checks | Composer manifest и audit, OpenAPI 3.1 semantic/compatibility gates, Laravel Pint, architecture guard, Larastan, два прогона тестов на SQLite, миграции и integration tests на PostgreSQL 17, проверка Redis cache |
| Differential code quality | Сравнение PHP/TypeScript/Vue с Git-базой: новые запрещённые зависимости блокируют, новые и ухудшенные превышения и копии требуют разбора; JSON сохраняется как artifact. |
| Backend feature suite (PostgreSQL) | Все Laravel feature tests на отдельной PostgreSQL 17 database в фиксированном случайном порядке |
| Redis queue delivery | Реальные import, storage cleanup и order confirmation jobs через отдельный Redis worker и PostgreSQL 17 |
| Admin full-stack smoke | Production build Admin, реальный Sanctum session/CSRF flow, Laravel, PostgreSQL 17 и Redis 7.4 без browser API mocks |
| Admin checks | `npm ci`, audit production-зависимостей, ESLint без warnings, Prettier format check, Vitest component/unit-тесты, TypeScript/Vite build, Playwright E2E в Chromium и axe accessibility scan |
| Client checks | `npm ci`, audit production-зависимостей, Prettier format check, Nuxt typecheck, все unit-тесты `e2e/*.test.mjs`, SSR build и production Playwright E2E в Chromium, включая content, preview и axe |
| Compose bootstrap | Валидация `compose.yaml`, проверка зависимостей запуска Admin smoke, clean-volume и stale-volume smoke для общего Composer volume и отдельных Admin/Client npm volumes |

### Проверки Admin на Windows

Отдельный workflow [Admin Windows approved UI](../.github/workflows/admin-windows-ui.yml)
запускается при push в `main` и pull request с изменениями в `frontend/admin/`, `frontend/shared/`
или в самом workflow, а также вручную. Его job `Approved palette and Windows
baselines` выполняет unit-тесты, сборку, три повтора холодного dev-smoke и сценарии Chromium из
`approvedPalette.spec.ts` и `adminBaseline.spec.ts`.

Production CI/CD и deployment относятся к
[Phase 11](../tasks/TODO.md#phase-11--production).

`Admin checks` на Linux и отдельный Windows workflow сохраняют browser
`test-results/` при падении на семь дней. [История исправлений PR #5](CI_PR5_REPAIR_2026-10-19.md).

### XLSX cleanup на Windows и Linux

Workflow [Backend XLSX cleanup](../.github/workflows/backend-xlsx-cleanup.yml) запускает
изолированные регрессии общего reader и reader цен/статусов на PHP 8.3 с
lock-зависимостями в Ubuntu 24.04 и Windows Server 2025. Запуск происходит при
изменении readers, cleanup, зависимостей и самих тестов; доступен также ручной запуск.
Проверяются успешное чтение, ранний отказ, частичный `open()`, немедленное
переименование/удаление исходника и очистка собственного кеша с сохранением чужого.
GC в дочернем процессе отключён, память ограничена 128 МБ для включения дискового
кеша. На Linux дополнительно проверяется отсутствие дескрипторов исходника в `/proc`.
Проверка не обращается к PostgreSQL и не заменяет backend feature/integration suite.

Локальный запуск на каждой поддерживаемой ОС:

```bash
cd backend
php vendor/bin/phpunit --no-progress tests/Unit/Services/ProductWorkbookReaderCleanupTest.php tests/Unit/Services/ProductPriceStatusWorkbookReaderCleanupTest.php
```

## Полный SQLite suite Backend в локальном Docker

После запуска backend с установленными lock-зависимостями выполните из корня
репозитория два раза последовательно:

```sh
docker compose exec -T backend php -d memory_limit=512M vendor/bin/phpunit --no-progress
docker compose exec -T backend php -d memory_limit=512M vendor/bin/phpunit --no-progress
```

Команда запускает оба набора `Unit` и `Feature` из
[`phpunit.xml`](../backend/phpunit.xml) без фильтров. Конфигурация принудительно
выбирает SQLite `:memory:` и тестовые cache, session, mail и queue drivers;
[`TestCase`](../backend/tests/TestCase.php) отклоняет cached config и доступ
к рабочей БД. Проверки PostgreSQL и реальной очереди запускаются отдельно.

Лимит 512 МБ установлен только для запускаемого тестового PHP-процесса через
[`php -d`](https://www.php.net/manual/en/features.commandline.options.php).
Стандартных 128 МБ локального образа недостаточно для полного suite.
Не переносите этот лимит в общий `php.ini`, Dockerfile, Compose или настройки
HTTP/worker. Регрессии, явно ограничивающие собственные дочерние процессы
128 МБ, сохраняют это ограничение.

Проверьте код завершения команды и итоговый вывод PHPUnit: число тестов,
assertions, условных пропусков и строку `Memory` с пиком памяти тестового процесса.
`--no-progress` убирает только индикатор прогресса; ошибки и итог сохраняются.
[Параметры PHPUnit 12.5](https://docs.phpunit.de/en/12.5/textui.html).
При росте потребления сначала повторите измерение и установите причину.

В [CI workflow](../.github/workflows/ci.yml) job `Backend checks` использует
PHP 8.3 и два последовательных `composer test`; явного `memory_limit` в этом
job нет. Composer очищает config cache и запускает `artisan test` с тем же
SQLite suite ([запуск тестов Laravel 13](https://laravel.com/docs/13.x/testing#running-tests)).
Локальная команда вызывает PHPUnit напрямую, чтобы задать
фиксированный лимит конкретному PHP-процессу; обязательные CI-проверки
и их конфигурация сохраняются.

После прогонов обычный CLI должен по-прежнему показывать 128 МБ во всех трёх
PHP-сервисах:

```sh
docker compose exec -T backend php -r 'echo ini_get("memory_limit"), PHP_EOL;'
docker compose exec -T queue php -r 'echo ini_get("memory_limit"), PHP_EOL;'
docker compose exec -T scheduler php -r 'echo ini_get("memory_limit"), PHP_EOL;'
```

## Client

`Client checks` после сборки запускает production SSR (`127.0.0.1:3015`) и
изолированный mock API (`127.0.0.1:8015`) через существующую конфигурацию Playwright.
Для запуска достаточно сборки и тестовых фикстур. Один worker последовательно
меняет сценарии mock API. При падении браузерного сценария Playwright сохраняет
trace и скриншот. CI публикует `.tmp/client-e2e/` из корня репозитория как
`client-linux-browser-evidence` на семь дней.

Для воспроизведения шагов Client на чистом Linux checkout:

```bash
cd frontend/client
npm ci
npm audit --omit=dev --audit-level=high
npm run format:check
npm exec nuxi typecheck
npm run test:unit
npm run build
npx playwright install --with-deps chromium
CI=true npm run test:e2e
```

Текстовые файлы Frontend используют LF по правилам `.gitattributes`. Prettier
запускается со стандартной настройкой конца строки.

Отдельного ESLint gate у Client нет: `typecheck` проверяет типы, а
`format:check` — форматирование. Они не заменяют ручное ревью обязанностей,
длины функций и раздельную оценку script/template/style Vue по
[регламенту качества](CODE_QUALITY_REVIEW.md#пороги-для-разбора).
Новые превышения, повторы и явные запрещённые зависимости дополнительно
показывает [дифференциальный контроль](#дифференциальный-контроль-качества).

### Аудит зависимостей Client

Client audit использует актуальную базу advisories, поэтому может перестать проходить даже без
изменения зависимостей в последнем коммите. Исправление выполняется совместимым обновлением
lock-файла, после которого обязательны чистый install, повторный audit, typecheck и SSR build:

```bash
cd frontend/client
npm audit fix --package-lock-only --ignore-scripts
npm ci
npm audit --omit=dev --audit-level=high
npm exec nuxi typecheck
npm run build
```

Для ветки `archiver@8.0.0` действует согласованное исключение: npm закрепляет
`readdir-glob` 4.0.0 до выпуска совместимого диапазона upstream. Обоснование,
проверки и условия снятия приведены в
[отчёте о зависимостях Client](CLIENT_DEPENDENCIES_2026-11-24.md).

Для `@vercel/nft` действует временный override `@mapbox/node-pre-gyp` на архив
[коммита Mapbox с поддержкой `tar` 8](https://github.com/mapbox/node-pre-gyp/commit/02818a425caa5360d88b1ede9fee6cc0c32d72ca).
Чистый install загружает архив с `codeload.github.com` и сверяет SHA-512 из lock-файла.
Снимите override, когда диапазон зависимости `@vercel/nft` позволит установить опубликованный
в npm `@mapbox/node-pre-gyp` с поддержкой `tar` 8. При снятии повторите проверки Client и
проверьте распаковку обычного `.tar.gz` через `node-pre-gyp`.

В той же цепочке `@vercel/nft` временно закреплён `glob` 15.0.20:
upstream-диапазон `glob` 14 не включает исправления обхода ignore-правил
[GHSA-ph72-6qx5-m2gq](https://github.com/advisories/GHSA-ph72-6qx5-m2gq) и
[GHSA-w4g8-mp59-hhc3](https://github.com/advisories/GHSA-w4g8-mp59-hhc3).
Override ограничен родителем `@vercel/nft`; прямые зависимости Nuxt и Nitro
не меняются. Снимите его, когда диапазон установленного `@vercel/nft` позволит
получить исправленный `glob` без переопределения. При добавлении и снятии
проверяются clean install, `npm ls`, audit, типы, SSR build и Client E2E,
а также трассировка assets и динамического `require` через `nodeFileTrace`:
вложенные и скрытые assets включены, вложенный `node_modules` исключён,
пути с пробелами обрабатываются корректно.

Состояние audit для конкретной ревизии фиксируется в её CI run или датированном
отчёте. [Запуск TASK-A056](https://github.com/Dennis-Job/AgatCeramic/actions/runs/36686153839),
[запуск TASK-C004](https://github.com/Dennis-Job/AgatCeramic/actions/runs/36827398873),
[ноябрьский CI follow-up](CI_FOLLOWUP_2026-11-09.md).

## Проверки Admin и визуальные эталоны

Полный audit инструментария Admin запускается из `frontend/admin` командой
`npm audit`; обязательный CI audit production-зависимостей сохраняет команду
`npm audit --omit=dev --audit-level=high`. При исправлении dev-цепочек обновлять
только затронутые пакеты в пределах совместимых диапазонов, затем проверять
чистый `npm ci`, оба audit и `npm run test:ci` в проектном Node.js 24.19.0.
Сравнивать lock с исходным: production-зависимости не должны меняться в рамках
обновления только тестового инструментария.

С `js-beautify` 2.1.0 цепочка Vue Test Utils использует `glob` 15 и `editorconfig` 4
через upstream-диапазоны. Прежние overrides из TASK-A107 больше не нужны;
исправленные транзитивные версии закреплены в
[lock-файле Admin](../frontend/admin/package-lock.json).

В `frontend/admin` команда `npm run format:check` запускает `prettier . ../shared --check`.
Она охватывает поддерживаемые Prettier файлы в каталоге Admin, включая `src/`,
тесты и корневые конфигурации вроде `tsconfig.json`. ESLint и Prettier исключают
`.tmp/` с локальными отчётами, трассировками и тестовыми сборками. Тот же каталог
исключён из Git по корневому [`.gitignore`](../.gitignore).
[Конфигурация ESLint](../frontend/admin/eslint.config.js),
[исключения Prettier](../frontend/admin/.prettierignore).

Tailwind 4 в [точке входа стилей Admin](../frontend/admin/src/styles/index.css)
использует `source(none)` и явные `@source` для `src/` и `index.html`.
QA-артефакты, unit/E2E fixtures и конфигурации не являются источниками production
utility classes. Границы не зависят от рабочего каталога или доступности корневого
`.gitignore` в Compose `/app`. При появлении нового источника разметки вне `src/`
его нужно добавить явно. [Регрессионный тест](../frontend/admin/tests/tailwindSources.test.ts)
в составе unit suite собирает реальные стили Vite/Tailwind, проверяет классы из
HTML, Vue и TypeScript и побайтовое равенство CSS до/после добавления QA-файлов.
Синтаксис источников описан в [документации Tailwind](https://tailwindcss.com/docs/detecting-classes-in-source-files).

Общие чистые [утилиты Frontend](../frontend/shared/README.md) входят в lint Admin
и format checks обоих приложений. Общие тестовые примеры выполняются в каждом
unit suite через его локальные адаптеры. Сборки независимы: из checkout нужны
приложение и соседний каталог shared, зависимости устанавливаются отдельно.
Compose монтирует shared только для чтения; готовые dist/.output автономны.

С 2026-10-13 текущая macOS-палитра утверждена владельцем также для Windows.
Проверка axe включает `color-contrast`. Helper сверяет цветовой контракт,
фильтрует только подтверждённые владельцем совпадения и прикладывает исходные
находки для таких случаев. Контракт, ограничения и порядок приёмки снимков
описаны в [ADMIN_APPROVED_PALETTE_TESTS.md](ADMIN_APPROVED_PALETTE_TESTS.md).

## Архитектура Backend

Backend architecture guard локально запускается после установки Composer dependencies:

```bash
cd backend
composer architecture
```

Блокирующие правила, review-сигналы и политика временного allowlist описаны в
[`ARCHITECTURE.md`](ARCHITECTURE.md#автоматические-границы).

## Дифференциальный контроль качества

Пакет [scripts/code-quality](../scripts/code-quality/README.md) не меняет сборки
Admin и Client. После установки Composer dependencies в `backend/`:

```bash
npm ci --prefix scripts/code-quality --ignore-scripts
npm run lint --prefix scripts/code-quality
npm test --prefix scripts/code-quality
npm run format:check --prefix scripts/code-quality
node scripts/code-quality/check.mjs --base HEAD --json .tmp/code-quality/report.json
```

`--base` обязателен: `HEAD` сравнивает незакоммиченные правки, SHA или Git ref —
все изменения относительно выбранной ревизии. Локально учитываются staged,
unstaged и неигнорируемые untracked исходники, удалённые файлы исключаются.
CI использует base SHA pull request, `before` для push, для ручного запуска
параметр `quality_base` либо родителя `HEAD`. Для нового ref с нулевым `before`
также берётся родитель. Неполная история, отсутствующая база или родитель,
ошибка parsing/анализатора завершают проверку с ошибкой; сравнение с пустой
базой или текущим HEAD не подставляется молча.

Проверяются production-исходники `backend/app`, `frontend/admin/src`,
`frontend/client/app`, `frontend/client/server` и `frontend/shared`.
Тесты, `.d.ts`, зависимости и build output не сканируются. Одинаковые сегодняшние
правила применяются к обеим версиям, код из базы не исполняется.

- TypeScript Compiler API считает длину функций и цикломатическую сложность
  (ветвления, циклы, catch, `?:`, `&&`, `||`, `??`); вложенные функции считаются
  отдельно. Пороги 40 строк / сложность 10, composable 200 строк.
- Vue compiler-sfc отделяет scripts, template и каждый style. Для Vue >300 строк,
  Nuxt page >150 и script setup >150 выводится сигнал; размер файла сопровождается
  разбором по блокам. Template/style не считаются TypeScript-функциями.
- jscpd сообщает повторяемые блоки от 5 строк и 70 tokens в PHP, scripts,
  templates и styles. Совпадения декларативных DTO, разметки и двух утверждённых
  UI-kit остаются поводом для разбора, не требованием объединить разные контракты.
- PHP получает зависимости и review-метрики из существующего ArchitectureGuard.
  Его отдельный `composer architecture` продолжает блокировать все действующие
  нарушения по прежним правилам, независимо от дифференциального отчёта.

Идентичность замечания не включает строку: добавление пустых строк не создаёт
новую проблему. Для старого превышения рост любой метрики отмечается как
`WORSENED REVIEW`. Отчёт содержит новые и существующие находки, файл, строку,
правило и причину. `--show-existing` также печатает прежние находки в консоль.
Новые запрещённые зависимости дают exit 1, технический сбой — exit 2;
размеры, сложность и копии сами по себе не меняют exit 0. Правила зависимостей
перечислены в [архитектуре](ARCHITECTURE.md#дифференциальные-границы-frontend).

В CI JSON доступен в artifact `code-quality-report`, краткий итог — в step
summary, полные новые сигналы — в логе. Локальная команда использует тот же
entrypoint, правила и формат. Размеры и совпадения разбираются согласно
[регламенту ревью](CODE_QUALITY_REVIEW.md#решение-по-замечаниям-и-закрытие-задачи).

Ограничения: static imports, re-exports, import types, literal dynamic imports
и `require` проверяются синтаксически; Nuxt auto-import, вычисляемый import,
семантические re-export-цепочки и произвольные aliases требуют ручного ревью.
Распознаются относительные пути и стандартные Client `~`, `@`, `~~`, `@@`.
DOM side effects без явного импорта, CSS `@import` и неизвестные внешние библиотеки
остаются ручной проверкой. Source symlinks отклоняются в обеих версиях.
Переименование файла/функции и изменение границ найденного клона могут показать
сигнал повторно. Anonymous callbacks различаются порядком внутри контекста.
Базовый долг не является разрешением на его расширение.

## Целостность документации и репозитория

Repository hygiene локально проверяется без установки зависимостей:

```bash
python3 scripts/check-repository-hygiene.py
```

Скрипт обходит tracked Markdown-файлы, проверяет относительные цели и anchors ссылок и отклоняет
tracked dependency/build/test/editor/runtime artifacts. Проверка database exports во всех Git refs
остаётся в отдельном
[`assert-no-database-artifacts.sh`](../scripts/assert-no-database-artifacts.sh).

### История Git и секреты

Repository security checkout использует полную историю. Скрипт
[`assert-no-database-artifacts.sh`](../scripts/assert-no-database-artifacts.sh) отклоняет SQL exports,
PostgreSQL dumps и backup archives как в текущем дереве, так и во всех publication refs
(local/remote branches and tags). Внутренние tool refs, которые не публикуются GitHub, не входят в
gate; публичные hidden PR refs обрабатываются GitHub Support после sensitive-data rewrite.
Gitleaks 8.30.1 загружается только с официального release, проверяется закреплённым SHA-256 и
сканирует `--all`; вывод находок всегда полностью редактируется. Версия и checksum обновляются
одновременно после проверки официального release manifest.

[`.gitleaksignore`](../.gitleaksignore) содержит четыре точных исторических fingerprint
для текста о `debounce`, `Enter` и недопустимых диапазонах: два в `CLIENT_UI_KIT.md`
и два в пояснениях TASK-A190 (`CI.md` и `tasks/DONE.md`).
Каждое исключение фиксирует commit, path, rule и line. Оно не исключает файл целиком
или новые находки в других коммитах; default rules и полное сканирование истории сохраняются.

## Запуск зависимостей в Compose

Compose smoke запускает [`scripts/test-compose-dependency-bootstrap.sh`](../scripts/test-compose-dependency-bootstrap.sh)
с отдельным project name и только временными named volumes. Он собирает реальные backend/node
images, подтверждает установку из чистых volumes, повторное использование общего `backend_vendor`
сервисами backend/queue/scheduler и обязательную переустановку после stale fingerprint для
Composer, Admin и Client. Cleanup удаляет только volumes временного smoke project и не обращается
к development database. Ошибка установки блокирует запуск соответствующего application process,
поскольку runtime-команда связана с bootstrap через `&&`.

## Контракт OpenAPI

OpenAPI tooling из `backend/openapi-tooling` устанавливается строго через `npm ci` по
lock-файлу. `npm test` запускает mutation tests проектных правил форматов/media types,
а `npm run lint` — закреплённый Redocly OpenAPI 3.1 ruleset и эти правила на
`docs/openapi.json`. Compatibility gate сравнивает спецификацию с PR base или
предыдущей ревизией push, когда та содержит OpenAPI. При ручном запуске
выполняется semantic gate. PHP mutation tests совместимости входят в обычный
backend suite. Breaking изменение требует major bump и явного раздела migration plan.

Локально проверки запускаются так:

```bash
cd backend/openapi-tooling
npm ci --ignore-scripts
npm test
npm run lint

cd ..
vendor/bin/phpunit tests/Unit/OpenApiCompatibilityCheckerTest.php
php scripts/assert-openapi-compatible.php <base.json> ../docs/openapi.json \
  --migration-plan ../docs/OPENAPI_MIGRATION_PLAN.md
```

## Наборы тестов Backend

Два последовательных запуска полного backend test suite защищают общие factory и другое
состояние тестовой инфраструктуры от недетерминированных коллизий между прогонами.

Отдельный job `Backend feature suite (PostgreSQL)` поднимает собственный PostgreSQL service с
базой `agatceramic_feature_test`, выполняет guarded `migrate:fresh` и все `tests/Feature` через
`phpunit.postgres-feature.xml`. Порядок тестов псевдослучайный с закреплённым seed `48048`, поэтому
скрытые зависимости от порядка выявляются воспроизводимо. `RefreshDatabase` создаёт схему один раз
и изолирует DB-dependent test cases транзакциями; перед suite база всегда пересоздаётся.

PostgreSQL-прогон является блокирующим и не заменяет быстрые SQLite-прогоны. Он фиксирует различия,
которые SQLite не моделирует: реальный signed-диапазон `smallint`, сравнение и casts JSON-колонок,
точность `decimal`, foreign/unique/check constraints, вложенные application-транзакции и
`lockForUpdate()`. Межпроцессные ожидания блокировок и `SKIP LOCKED` остаются в специализированных
integration suites, поскольку feature suite намеренно однопроцессный.

PostgreSQL integration-тесты отдельно проверяют неизменяемость журнала аудита,
инварианты каталога, защиту последнего активного суперадминистратора, retention,
конкурентную очистку гостевых корзин и
выделение читаемых номеров заказов при параллельном checkout. Конкурентные
сценарии используют независимые PHP-процессы и соединения. `Backend checks`
также проверяет запись и чтение через Redis cache store и подключение очереди Redis.
Перечень вызовов находится в [workflow](../.github/workflows/ci.yml).

### Интеграция очереди Redis

Отдельный blocking job `Redis queue delivery` запускает Compose profile `queue-integration` с
эфемерными PostgreSQL 17 и Redis 7.4 без опубликованных портов и persistent data volumes. Тест
отправляет `ProcessProductImport`, `DeleteStoredFile`, `SendOrderMail` и `SendCallbackMail` в настоящую Redis
queue и обрабатывает их отдельными `queue:work` процессами. Проверяются after-commit visibility,
identifier-only payloads без PII и file paths, завершение import и cleanup, order confirmation,
реальный delayed retry/backoff, terminal failure и `failed_jobs`, stale cleanup redispatch и
идемпотентность duplicate delivery. Каждый worker имеет `--max-time` и внешний process timeout;
диагностика ограничена техническими ID, статусами и именами job classes.

Конфигурация [`phpunit.redis-queue.xml`](../backend/phpunit.redis-queue.xml) включает
smoke доставки и два набора проверки импорта:

- [`ProductImportQueueTest`](../backend/tests/Integration/ProductImportQueueTest.php) загружает
  синтетические XLSX через Laravel HTTP kernel и читает статус через API. Проверяет общий
  импорт без `category_id`, шаблоны создания/редактирования категории, отказ preflight без
  записи каталога, поздний откат товара/характеристик/URL/SKU/аудита, сохранение/смену/очистку
  коллекции и запрет создания через ошибочный SKU шаблона редактирования. Владелец получает
  читаемый XLSX ошибок после удаления исходника; другой менеджер получает `404`.
- [`ProductImportQueueRecoveryTest`](../backend/tests/Integration/ProductImportQueueRecoveryTest.php)
  в обоих режимах проверяет PostgreSQL `23505` после INSERT, продолжение после границы
  100 строк и повтор исходного зарезервированного задания после `SIGKILL`. Тестовая advisory
  lock останавливает worker перед commit checkpoint второй строки, когда первая уже
  сохранена. После остановки проверяются откат незавершённой строки, SKU, аудит и продолжение
  с checkpoint. Затем повторная доставка завершённого импорта не меняет товары, ошибки,
  план, счётчики и аудит. После завершения проверяется реальная очередь очистки исходного XLSX.

Тесты импорта пересоздают только разрешённую изолированную схему через `migrate:fresh`,
без оборачивающей транзакции: отдельный worker должен видеть committed fixtures.
Тестовые PostgreSQL triggers удаляются в `finally`. Для повтора после `SIGKILL` тест
переносит срок одной Redis reservation в прошлое вместо ожидания 90 секунд; миграцию
просроченного задания и повтор выполняет настоящий Laravel worker. Production `retry_after`
и backoff импорта не меняются. Отдельный HTTP-сервер и браузер в этой проверке не запускаются.

Production backoff cleanup-job остаётся `60,300` секунд. Только изолированная конфигурация
`phpunit.redis-queue.xml` задаёт `1,1`, чтобы проверить оба delayed retry в bounded CI run. Redis
gate разрешает только database `14`, prefix `agatceramic-queue-test:` и localhost либо внутренний
Compose host `queue-test-redis`; PostgreSQL gate аналогично разрешает отдельную базу
`agatceramic_queue_test`. Перед тестом оба fail-closed guard выполняются до `migrate:fresh` и
очистки изолированной Redis database.

Локальный воспроизводимый запуск не использует development PostgreSQL/Redis:

```bash
docker compose -p agatceramic-queue-test --env-file .env.example \
  --profile queue-integration run --rm queue-integration
docker compose -p agatceramic-queue-test --env-file .env.example \
  --profile queue-integration down --volumes
```

Отдельный project name обязателен: он изолирует test containers, network и dependency volume от
уже запущенного development Compose project, поэтому `down --volumes` удаляет только test volume.

### Изоляция тестовых баз

После инцидента 2026-09-03 тестовые параметры принудительно задаются и через `<env>`, и через
`<server>`: Docker заполняет `$_SERVER`, который Laravel читает раньше `$_ENV`. Одного
`<env force="true">` недостаточно для изоляции рабочей БД. Обычный `php artisan test`, включая
запуск через `docker compose exec -T backend`, использует только SQLite `:memory:`, cache/session
`array` и синхронную очередь. `Tests\\TestCase` до запуска `RefreshDatabase` запрещает небезопасное
подключение, URL подключения и запуск с кэшированной конфигурацией.

PostgreSQL integration-тесты запускаются с `--configuration=phpunit.postgres.xml`, feature suite —
с `--configuration=phpunit.postgres-feature.xml`, а Redis queue suite — с
`--configuration=phpunit.redis-queue.xml`. Разрешены только отдельные базы `agatceramic_test`,
`agatceramic_feature_test`, `agatceramic_queue_test` и `agatceramic_admin_smoke_test` при `CI=true`.
Перед каждым destructive reset CI и
локальный runner вызывают `scripts/assert-safe-postgres-test-environment.php`: он fail-closed
проверяет `APP_ENV=testing`, `CI=true`, драйвер `pgsql`, разрешённый test host, точное allowlisted имя
базы, пустой `DB_URL` и отсутствие cached config. Не запускать `migrate:fresh`, `db:wipe`
или тесты против локальной базы
`agatceramic`.

Локальный runner
[`run-postgres-integration.ps1`](../backend/scripts/run-postgres-integration.ps1)
требует явный флаг сброса тестовых БД, задаёт обе test-only базы, проверяет
`pdo_pgsql` и запускает миграции, сценарии аудита, каталога, защиты суперадминистратора,
retention и гостевой корзины, а также полный feature suite с `CI=true`. Обе базы должны быть заранее
созданы на разрешённом localhost PostgreSQL. Пароль передаётся параметром
процесса и не сохраняется в репозитории. Проверки Redis cache и конкурентной
выдачи номеров заказов входят в шаги `Backend checks` в CI.

Для Redis queue suite поддерживаемым локальным способом является Compose profile выше. Внутренний
[`run-redis-queue-integration.sh`](../backend/scripts/run-redis-queue-integration.sh) запускается
только после обоих safety guards и не предназначен для development database/services.

Разбор инцидента и проверка восстановления: [DATABASE_RECOVERY_2026-09-03.md](DATABASE_RECOVERY_2026-09-03.md).

## Браузерные проверки Admin

### Холодный запуск Vite dev

Отдельный [dev-smoke](../frontend/admin/dev-e2e/coldStart.spec.ts) использует
реальный Vite с конфигурацией приложения и новый временный dependency cache
для каждого сценария. Проверяются `/login`, прямой вход в `/profile` с сессией
и перенаправление гостя без запроса защищённого view. В браузере исполняются
адаптеры `phone`/`formatMoney` с общими исходниками; файл вне разрешённого дерева
проверяется безопасным временным canary и должен вернуть `403`.
API подменён синтетической сессией; Laravel и рабочая БД не используются.

```sh
cd frontend/admin
npm run test:dev -- --repeat-each=3
```

Проверка не подключается к уже запущенному dev-серверу и не удаляет его кеш.
У каждого теста свой loopback port, после завершения закрываются Vite и watcher,
удаляется только его временный каталог. Навигация ждёт `domcontentloaded`
не более 15 секунд; видимая форма проверяется отдельно. Retries отключены.
В `test-results/dev/` сохраняется JSON запросов, статусов и незавершённых URL;
при сбое дополнительно сохраняются Chromium trace и screenshot. Заголовки
и тела API-запросов в JSON не записываются.

Linux `Admin checks` запускает три повтора через Compose перед production E2E;
Windows workflow запускает ту же команду после установки Chromium. При падении
артефакты входят в существующий browser-evidence upload. Тест проверяет текущий
каталог: для сравнения QA-артефактов и чистого checkout его запускают в обоих
каталогах на одной версии Node и lock-зависимостях. Успешная Linux-проверка
сама по себе не подтверждает Windows. Исследование исходного таймаута ведётся
в [TASK-A177](../tasks/IN_PROGRESS.md#task-a177--холодная-загрузка-admin-в-vite-dev-на-windows).

### Production E2E

Admin E2E в CI и локальном Compose запускает production-сборку SPA через Vite preview в одном
поддерживаемом `admin-e2e` Docker-окружении; CI явно передаёт безопасный `.env.example`. Это
устраняет различия системных шрифтов и Chromium rasterization между hosted runner и средой, в
которой создаются Linux visual snapshots, без ослабления pixel-diff threshold.
С TASK-A062 обычный Playwright-прогон использует `updateSnapshots: 'none'`:
отсутствующий или несовпадающий baseline завершает тест ошибкой. Новые actuals
сначала проходят независимое UI Design Guard-ревью, затем копируются в эталоны
и проверяются повторным строгим прогоном. `expect.soft` для набора UI-kit crops
собирает все различия за один прогон, сохраняя failed-статус теста при любом diff.
Responsive/axe матрица проверяет маршруты на ширинах
320/640/768/1024/1280/1440/1920/2560 px и требует пустой список нарушений после
применения утверждённых исключений контраста. Маршруты перечислены в
[`adminBaseline.spec.ts`](../frontend/admin/e2e/adminBaseline.spec.ts).

Playwright retries отключены во всех окружениях: каждый упавший тест немедленно делает suite
неуспешным и не может быть скрыт успешной повторной попыткой.
Visual-тест открытого `UiDatePicker` фиксирует системное время, чтобы подсветка текущего дня не
меняла snapshot без изменения интерфейса.
Детерминированные browser-level mock-ответы API удерживают
loading-состояния управляемыми deferred fixtures до явного release, а не таймерами. Проверяются
маршрутизация, восстановление административной сессии, каталоговые представления и интерактивные
компоненты без зависимости от общей тестовой базы данных. Профильные проверки
axe блокируют serious/critical нарушения на маршрутах, списках и в открытых
диалогах с учётом утверждённых исключений контраста. Backend API-контракт
отдельно защищён Laravel-тестами и OpenAPI.

Снимок `/orders error state` использует
[`deferOrdersErrorBaseline`](../frontend/admin/e2e/ordersErrorBaseline.ts): ответы
с ошибками счётчиков и сотрудников отпускаются после появления предыдущего
уведомления, затем завершаются запросы статусов и списка. Перед снимком проверяются
три кнопки повтора в утверждённом порядке и готовность статистики. Навигация ждёт
`commit`, чтобы не ожидать `networkidle` при удерживаемых запросах. Это условие
готовности fixture; приложение продолжает выполнять запросы параллельно.

Сценарий замены старого статуса в `orders.spec.ts` перед прокруткой и снимком
ждёт успешного повторного `GET /api/v1/admin/orders/1` и доступности кнопки «Закрыть заказ».
Ожидание ответа регистрируется до сохранения, а кнопка закрытия становится доступной
после завершения обновления карточки, истории, комментариев и списка. Текст выбранного
статуса уже присутствует в локальном черновике до ответа сохранения; сам по себе
он не подтверждает готовность карточки. На время повторной загрузки форма
размонтируется, поэтому преждевременный
[`scrollIntoViewIfNeeded`](https://playwright.dev/docs/api/class-locator#locator-scroll-into-view-if-needed)
может потерять DOM-элемент. Исходные проверки статуса и независимой оплаты выполняются
после этой границы, без задержек по таймеру или retries.

Проверка редакторов команды в `teamAccess.spec.ts` перед полным axe scan ждёт
`Animation.finished` у кнопки открытия. После загрузки справочника она становится
доступной, click запускает hover, а появившийся диалог снимает его и переводит фокус
на кнопку закрытия. Геометрия кнопки уже стабильна, пока 150-мс переход цвета ещё
продолжается; сканирование всей страницы включает и эту кнопку за диалогом.
Ожидание ограничено её переходами, сохраняет полную область axe и прежние правила
контраста. Сценарий проверяет обе формы, Escape и возврат фокуса на ширинах
320/640/768/1024/1280 px. Цвета, анимации, исключения и retries не меняются.

Проверка общей характеристики в `catalog.spec.ts` перед axe scan ждёт
`Animation.finished` у переходов поля «Рисунок». После раскрытия меню поле
остаётся под указателем, пока фокус уже находится в вынесенном меню. Видимость
меню и [стабильная геометрия Playwright](https://playwright.dev/docs/actionability#stable)
не означают завершения перехода цвета. Ожидание
[Web Animations](https://www.w3.org/TR/web-animations-1/#dom-animation-finished)
сохраняет hover, клавиатурный фокус, анимацию и область сканирования; axe проверяет
конечную палитру с прежними точечными исключениями. Промежуточные оттенки не
добавляются в `approvedContrastPairs`.

Локальный Compose runner запускается отдельной командой `docker compose --profile test run --rm admin-e2e`.
Он выполняет чистый `npm ci`, устанавливает Chromium в отдельный volume и запускает production E2E;
dev-сервис `admin` и его `node_modules` не используются и не изменяются.

### Сверка эталонов на рабочей Windows

Эталоны `*-chromium-win32.png` проверяются на GitHub-hosted Windows в
[Admin Windows approved UI](../.github/workflows/admin-windows-ui.yml). Linux использует свой
набор снимков в `admin-e2e`. Для сравнения на рабочей Windows запустите следующие команды
из `frontend/admin` с Node.js 24.19.0. Playwright установит свою версию Chromium.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd exec playwright install chromium
npm.cmd exec playwright test -- adminBaseline.spec.ts --workers=2 --grep 'Admin baseline: /(products|roles|permissions|settings)$'
```

При расхождении Playwright сохраняет `*-expected.png`, `*-actual.png` и `*-diff.png` в
`frontend/admin/test-results/`. В проверке 2026-12-09 на рабочей Windows с региональным
форматом `ru-RU` различия ограничились следующими фрагментами:

| Маршрут | Фрагмент | Отличающихся пикселей по Playwright |
| --- | --- | ---: |
| `/products` | Моноширинный SKU `MONTE-1` | 244 |
| `/roles` | Моноширинный код `catalog.manage` в назначенных правах | 313 |
| `/permissions` | Моноширинный код `catalog.manage` в справочнике | 313 |
| `/settings` | Подсказка нативного поля «Дата решения», `dd.mm.yyyy` локально и `mm/dd/yyyy` в CI | 211 |

Вне указанных фрагментов PNG совпали попиксельно. Системный моноширинный шрифт даёт
те же глифы, что на трёх прежних эталонах рабочей Windows. В `/settings` различие
соответствует региональному формату даты Windows.
При пороге 30 пикселей все четыре проверки на этой рабочей Windows завершаются ошибкой
сравнения. Сверьте область расхождения и результат для той же ревизии в GitHub Actions,
прежде чем обновлять PNG. Происхождение Windows-эталонов и их независимое ревью описаны
в [отчёте PR #5](CI_PR5_REPAIR_2026-10-19.md#hosted-windows-follow-up).

### Сквозная проверка с Laravel

Отдельный blocking job `Admin full-stack smoke` не дублирует visual suite. Compose profile
`admin-smoke` собирает Admin с `VITE_API_BASE_URL=/api/v1`, обслуживает production bundle через
Vite preview с same-origin proxy к Laravel и поднимает эфемерные PostgreSQL/Redis без опубликованных
портов. Playwright без `page.route()` проходит настоящий Sanctum CSRF/login/logout flow, читает и
изменяет representative Catalog, order и contact записи, а затем проверяет route permission,
backend `403` и стандартные `forbidden`/`unauthenticated` error envelopes.

Обе учётные записи, пароли и синтетические contact/order данные генерируются при запуске. Только
идентификаторы учётных записей и пароли записываются с mode `0600` во временный Compose volume;
синтетические PII остаются в PostgreSQL tmpfs. Trace, screenshots и video отключены, credentials не
печатаются; `if: always()` удаляет containers, network и volumes даже после failure. Локальный
воспроизводимый запуск:

```bash
docker compose -p agatceramic-admin-smoke-test --env-file .env.example \
  --profile admin-smoke run --rm admin-smoke-e2e
docker compose -p agatceramic-admin-smoke-test --env-file .env.example \
  --profile admin-smoke down --volumes
```

Отдельный project name обязателен, чтобы cleanup не затронул development Compose.

Cold preparation вынесена в one-shot `admin-smoke-backend-bootstrap`
(Composer + safety guard + migrations + fixtures, bounded 300s) и
`admin-smoke-bootstrap` (npm + build, bounded 360s). Runtime ждёт
`service_completed_successfully`; прежний HTTP health budget начинается после
подготовки. Build artifacts изолированы в `admin_smoke_dist`, shared только
между двумя Admin test services. TERM kill grace — 10 секунд.

Compose job проверяет конфигурационный regression gate. Полная локальная
проверка independent bootstrap failures, clean volumes, readiness и настоящего
browser smoke доступна отдельно:

```sh
node scripts/test-admin-smoke-bootstrap.mjs --config-only
node scripts/test-admin-smoke-bootstrap.mjs --browser-smoke
```

Harness отказывается переиспользовать уже существующие project resources и
в `finally` удаляет только свой отдельный project. Optional `--composer-audit`
выполняет отдельный audit и передаёт nonzero exit; network failure не считается
успешной security-проверкой.

### Локальные команды Admin

Локальная команда `npm run test:ci` после `npm ci` объединяет ESLint, Prettier
check, unit-тесты, production build и Playwright в текущей ОС. CI отдельно
выполняет dependency audit и запускает Linux E2E в описанном выше Compose
профиле. Быстрая проверка без браузера доступна как `npm run check`.
