# Очереди и планировщик

Laravel использует Redis в качестве backend по умолчанию для очередей. Данные
очередей изолированы в базе Redis `2`; базы `0` и `1` остаются зарезервированными
соответственно для подключения Redis по умолчанию и кеша.

Сервис `queue` запускает `php artisan queue:work redis --sleep=3 --tries=3
--max-time=3600`. Задача, завершившаяся ошибкой, будет повторно обработана
воркером не более трёх раз; окончательно неуспешные задачи Laravel сохраняет в
таблице PostgreSQL `failed_jobs`. Воркер завершает работу через час, после чего
Docker перезапускает его. Это позволяет подхватывать новый код приложения во
время разработки. Задачи отправляются в очередь только после фиксации
охватывающей их транзакции БД (`after_commit=true`).

## Подтверждения заказов

Checkout атомарно записывает заказ и `order_mail_deliveries`: `admin` всегда,
`customer` для нового заказа с обязательным email. Исторические заказы без
email по-прежнему поддерживаются. После commit отправляются независимые
`SendOrderMail(deliveryId)`; payload содержит только ID. Магазин получает письмо
на актуальный `site_settings.notification_email`, клиент — на email заказа.
Подтверждение содержит все введённые данные, snapshots позиций и публичные
контакты сайта; Reply-To использует публичную почту, без служебного адреса.

Сбой Redis не отменяет заказ: durable pending-записи восстанавливает scheduler
через `orders:retry-mail` каждые пять минут (до 100 записей за запуск, минимум
пять минут между dispatch). У каждой доставки свои статус и лимит 9 попыток;
jobs используют 3 попытки и backoff 30/120 секунд. `orders:retry-mail
--retry-exhausted` явно сбрасывает исчерпанные pending-доставки после исправления
SMTP. Пустая/некорректная почта магазина оставляет admin pending без расхода
попыток, не мешая клиенту. Sent-записи пропускаются; обезличенные заказы — skipped.

Shared `MailTransportSafety` блокирует log и вложенные цепочки с log, как для
обращений. Исключения SMTP заменяются общим текстом без previous exception,
dispatch-ошибки журналируются только с delivery ID. Старый `SendOrderConfirmation`
с orderId совместим с уже поставленными задачами и обрабатывает только customer.
Миграция не рассылает старые заказы. Row locks предотвращают обычные дубли;
окно между приёмом SMTP и фиксацией sent_at не даёт гарантии exactly-once при
аварии процесса. Резервные копии восстанавливаются по существующему порядку.

`failed_jobs` не является долговременным журналом. Lifecycle policy ограничивает хранение
payload/exception 30 днями от `failed_at`; jobs обязаны сериализовать только технические ID, а
exception перед сохранением не должна содержать PII. `retention:technical` dry-run показывает
только count/cutoff, а gated `--apply` удаляет один bounded batch вместе с expired database sessions
и password reset tokens. Пока не завершён operational approval gate ADR-014, scheduler
регистрирует только dry-run.

Сервис `scheduler` запускает `php artisan schedule:work`. В TASK-016 создаётся
только процесс планировщика: расписания следует регистрировать через API
планирования Laravel при реализации соответствующей бизнес-задачи. Не добавляйте
команды-заглушки в расписание.

TASK-029B registers the daily `audit:prune` command. It permanently removes audit records older
than the configured five-year retention period. TASK-A044 schedules retention dry-runs at
01:10/01:20/01:30 and, only after the dual production gate is active, apply batches at
02:10/02:20/02:30. Every command uses `withoutOverlapping` and records append-only metrics/failures.

Guest carts have an independent technical lifecycle. The scheduler runs `cart:prune` hourly with
`withoutOverlapping`; each run locks and deletes at most the configured batch of expired rows and
reports aggregate deleted/remaining counts only. Cart writes and checkout lock the same cart row;
PostgreSQL cleanup uses `SKIP LOCKED`, leaves in-flight carts for a later run and rechecks
`expires_at` before deletion.

## Письма по заявкам сайта

`POST /api/v1/callback-requests` в одной транзакции создаёт обращение и
`callback_mail_deliveries` только для администратора. Email клиента не собирается,
письмо клиенту не отправляется; прежние callback customer-задачи безопасно пропускаются.
`POST /api/v1/partner-requests` и `POST /api/v1/email-requests` в той же схеме
создают две доставки `admin` и `customer`. Каждая имеет собственный статус/лимит
попыток: сбой одной не повторяет уже отправленную другую. Название таблицы/job
сохранено для совместимости; новых миграций для расширения типов нет.
После commit dispatch выполняется безопасно: недоступность Redis не превращает
сохранённую заявку в ошибку формы. `SendCallbackMail` несёт только ID доставки,
получает актуальные контакты из БД, отправляет через настроенный Laravel mailer.
Получатель новых заявок берётся из актуального `site_settings.notification_email`
во время выполнения job. `ADMIN_EMAIL`, клиентский и партнёрский адреса не
используются как fallback; изменение настройки применяется и к ещё не отправленным
задачам без перезапуска worker. `ADMIN_APP_URL` задаёт ссылку на обращение в письме.

SMTP использует `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`,
`MAIL_PASSWORD`, `MAIL_FROM_ADDRESS`/`MAIL_FROM_NAME`, `MAIL_SCHEME` при необходимости.
При `MAIL_MAILER=log` или цепочке failover/roundrobin с log отправка не выполняется: delivery остаётся pending без
расхода попыток и без записи персональных данных письма в application log.
Для порта 465 Laravel автоматически выбирает implicit TLS; для 587 используется
SMTP с STARTTLS согласно поддержке сервера. `MAIL_TIMEOUT=30` ограничивает операцию,
job timeout=60 ниже Redis retry_after=90. После изменения `.env` очистить config cache
и перезапустить долгоживущие `queue`/`scheduler`; Laravel API читает конфигурацию заново
на запрос, если cache отсутствует. Драйвер `log` не использовать для реальных контактов.

Отправка администратору выполняется с тремя попытками и backoff 30/120 секунд.
Row lock и `status=sent` исключают повтор уже отмеченного успеха, в том числе при
повторном dispatch. SMTP не предоставляет exactly-once: разрыв после приёма письма
сервером до сохранения `sent_at` может привести к повтору. Transport exception
заменяется безопасным сообщением без предыдущего exception; queue/failed_jobs не
сохраняют адрес, пароль или тело письма. Удалённые/обезличенные обращения пропускаются.

Scheduler каждые пять минут выполняет `callbacks:retry-mail`: до 100 pending записей,
последний dispatch не позже пяти минут назад; после девяти попыток отправки
автоматический recovery останавливается. Ручной запуск той же команды:

```powershell
docker compose exec backend php artisan callbacks:retry-mail
```

При pending сначала проверить очередь и SMTP; счётчики/статусы доступны в
`callback_mail_deliveries`. После исправления SMTP командой
`callbacks:retry-mail --retry-exhausted` можно явно сбросить лимит до 100 исчерпанных
pending-доставок. Проверка лимита есть и под row lock job; успешные доставки не
сбрасываются и повторно не отправляются.
Пустой/некорректный `notification_email` оставляет admin-доставку pending до настройки
без расходования SMTP-попыток; после настройки recovery отправляет письмо.
Исторические обращения автоматически не рассылаются.

## Durable storage cleanup

Product and product-image deletion writes one `storage_cleanup_tasks` record per
file in the same database transaction that removes the catalog row. A
`DeleteStoredFile` job is dispatched only after commit, so a storage or Redis
failure cannot lose the cleanup intent or roll back an already accepted catalog
deletion. Jobs are idempotent, record attempt count, last error and completion
time, and use Laravel's normal retry/`failed_jobs` handling.

The scheduler runs `storage-cleanup:retry` every five minutes. It redispatches
eligible pending/failed records and recovers tasks left behind by queue outages.
It also recovers a `processing` task whose last attempt is older than ten minutes;
newer processing work is left untouched to avoid duplicate live dispatch.
Operators can inspect and trigger a bounded batch manually:

```powershell
docker compose exec backend php artisan storage-cleanup:retry --limit=100
```

The command prints the dispatched count and a status summary. Persistent
`pending` or `failed` rows, increasing `attempts`, and populated `last_error`
values are the operational signal to investigate the configured disk before
retrying. Completed rows are retained as cleanup history.

## Product imports

`POST /api/v1/admin/products/import` сохраняет XLSX на приватном диске `local`, создаёт
запись импорта и после commit передаёт `ProcessProductImport` в очередь. Этот HTTP endpoint
всегда использует очередь. Гарантия полного отката книги относится только к прямому
синхронному вызову сервиса; она не распространяется на загрузку через API или Admin.

### Границы отката

| Режим | Ошибка до записи товаров | Ошибка при записи строки | Прерывание обработки и продолжение |
| --- | --- | --- | --- |
| Синхронный `ProductImportService::import` | Ошибка чтения или проверки книги оставляет каталог без изменений. | Планирование и запись всех строк находятся в одной транзакции. Исключение откатывает изменения всей книги. | Worker и контрольной точки нет. Незавершённая транзакция откатывается; повторный вызов начинает книгу заново. |
| Общий импорт через очередь, без `category_id` | Первый job проверяет всю книгу без записи товаров. Если найдены ошибки строк, сохраняет их и завершает импорт как `completed`, не применяя даже корректные строки и не создавая план записи. | После успешной проверки сохраняется нормализованный план в `product_import_items`. Поздняя ошибка валидации или уникальности откатывает только текущую строку; её ошибка и счётчики фиксируются, обработка следующих строк продолжается. | Уже зафиксированные строки сохраняются. Повторная доставка обрабатывает только элементы плана со статусом `pending`. |
| Шаблон категории через очередь, с `category_id` | Несовпадение или неверные метаданные категории отклоняются HTTP `422` до сохранения исходника и создания задания. Worker повторно проверяет категорию и структуру книги до записи строк текущего запуска. Общей предварительной проверки значений всех строк нет. | Каждая строка проверяется и записывается независимо. Ошибка валидации или уникальности откатывает только эту строку; её ошибка и счётчики фиксируются, следующие строки обрабатываются. | Уже зафиксированные строки сохраняются. При повторе исходник читается заново, строки до `last_processed_row` включительно пропускаются. |

В обоих режимах очереди изменения товара, характеристик, коллекции, URL, выделения SKU и
аудита ошибочной строки откатываются вместе. Вложенная транзакция строки отделяет этот откат
от сохранения её ошибки. Успех или зарегистрированная ошибка строки, счётчики и
`last_processed_row` фиксируются атомарно под блокировкой записи импорта; для общего импорта
в той же транзакции меняется статус элемента плана.

Необработанное исключение (в том числе ошибка сохранения контрольной точки) откатывает
текущую транзакцию строки и передаётся очереди для повтора. При потере worker до commit
текущая строка также откатывается. После повторной доставки она обрабатывается снова,
а зафиксированные строки, ошибки и аудит не дублируются. Ошибка чтения файла или структуры
не является ошибкой отдельной строки. Если она возникает при повторном чтении шаблона
категории после выполненного пакета, прежние результаты сохраняются.

Один job записывает до 100 строк с бюджетом 35 секунд, проверяемым между строками,
затем ставит продолжение в очередь. Чтение книги, preflight и отдельная долгая строка могут
выйти за этот бюджет. Таймаут job — 80 секунд, меньше Redis `retry_after`; лимит —
три попытки на job с backoff 30 и 120 секунд. При исчерпании попыток импорт получает `failed`; прежние commit не
откатываются в обоих режимах очереди. Повторная доставка терминального (`completed` или
`failed`) импорта ничего не применяет. Исправление и повторная загрузка файла создают новый
импорт, а не продолжают терминальную запись.

### Статусы, счётчики и отчёты

Admin опрашивает ресурс импорта. `pending` означает ожидание обработки, `processing` —
начатый импорт, включая ожидание следующего пакета или повтора после сбоя.

- `completed` означает завершённую обработку или отказ общей предварительной проверки.
  Это не обещание успешной записи всех строк: возможны частичные или полные ошибки строк.
- `failed` означает окончательный сбой файла, окружения или исполнения, а не обычную
  ошибку строки. Ранее созданные/обновлённые товары и зарегистрированные ошибки сохраняются;
  необработанные строки могут остаться. Причина доступна в `error_message`.
- `total_rows` — число прочитанных непустых строк. `processed_rows` включает успешно
  обработанные и ошибочные строки; `created_rows` и `updated_rows` считают отдельно
  успешные создания и обновления. `failed_rows` — число зарегистрированных ошибок строк,
  а не число сбоев worker или неприменённых товаров.
- При отказе общей предварительной проверки `processed_rows = total_rows`,
  `created_rows = updated_rows = 0`, `failed_rows` равно числу ошибочных строк. Корректные
  строки этой книги тоже не записаны, поэтому равенство
  `processed_rows = created_rows + updated_rows + failed_rows` здесь не гарантируется.
  После успешного preflight и для шаблона категории это равенство соблюдается.

Лимит книги — 5000 непустых строк (в шаблоне категории строки 2–5001), размер — 10 MiB.
После `completed` или окончательного `failed` планируется удаление приватного исходника;
между пакетами и попытками он сохраняется. Значения и сообщения ошибочных строк остаются
в `product_import_errors`. Владелец с `imports.manage` может получить XLSX-отчёт при
терминальном статусе и `failed_rows > 0`, даже после удаления исходника. Для категории
отчёт содержит пригодный для повторной загрузки шаблон только ошибочных строк. Для общего
импорта это список ошибок: исправляют исходную книгу/актуальный экспорт; после частичной
записи учитывают уже применённые строки. Подробности HTTP и отчётов — в
[API](API.md#гарантии-импорта-товаров).

Границы пакетов и восстановление после SIGKILL проверяются на PostgreSQL с отдельным
Redis worker в [интеграционных тестах](CI.md#интеграция-очереди-redis), включая позднюю
ошибку уникальности и повторную доставку завершённого импорта.

### Планирование импорта групп вариантов

`ProductGroupChangePlanner` подготавливает справочники на один вызов, затем проверяет
строки в порядке листа и пересечения итогового состава. `ProductGroupImportReferenceQuery`
читает атрибуты одним запросом, ID групп по уникальным исходным кодам и ID товаров
по уникальным SKU — пакетами до 500 значений. Число SELECT этого этапа равно
`1 + ceil(число кодов / 500) + ceil(число SKU / 500)`; пустой справочник не запрашивается.
Состав каждого ключа разворачивается один раз даже при повторяющихся строках группы.
Строковые коды и SKU, включая ведущие нули, сохраняются при дедупликации.

`ProductGroupImportRowPlanner` проверяет поля, роли характеристик и состав по готовым
справочникам без SQL. Между вызовами справочники не кешируются. Порядок сообщений,
legacy/current XLSX и атомарное применение через `ProductGroupManagementService::applyBulk`
с повторной проверкой актуального состояния сохраняются.

## Bulk product-image imports

`POST /api/v1/admin/product-image-imports` persists a manager-uploaded ZIP privately and dispatches
its own queue job after commit. The worker inspects the archive, validates each SKU folder, and
writes the validated images to new public paths before acquiring any gallery locks. Each attempt
uses its own directory and retains the filenames used for ordinal matching and audit. Files are
read individually with a size limit. The import then locks its status row and the product in that order,
rereads the checkpoint and current gallery, and commits the image references, counters, audit,
and cleanup records for replaced files together. A retry resumes at the first unfinished SKU and
cannot publish a second generation for a committed checkpoint. An invalid folder records an error
while valid folders continue.

Every new path has a durable cleanup reservation before the write. Publication cancels these
reservations in the gallery transaction. A failed attempt releases its unpublished files to the
cleanup queue. A terminated worker leaves reservations that become eligible for scheduled cleanup
ten minutes after staging begins. Job timeout is 80 seconds. The previous gallery stays readable
through a failed write or rollback. Replaced files and terminal source ZIPs use the same cleanup
queue. The cleanup job removes files individually, so a local public disk can retain empty
generation directories.
The status record and owner-only CSV error report remain available after cleanup of the source ZIP.

ZIP inspection skips Finder metadata (`__MACOSX/`, `.DS_Store`, `._*`) after checking
entry sizes, total limits, paths and symbolic links. Metadata does not create SKU groups
or affect gallery counters; an archive with only metadata is rejected as empty.

### TASK-A071 PostgreSQL measurements

The benchmark replaced one gallery of 96 PNGs, 1,229,693 bytes per image and 112.58 MiB per
generation. Values are medians of three local runs per version on PostgreSQL 17.9 and PHP 8.3.35
using the local filesystem. Processing time excludes fixture creation and execution of cleanup
jobs. The lock interval was measured from the return of the product's `SELECT … FOR UPDATE` to
the first post-commit callback. Each run verified the gallery and compared SHA-256 hashes before
cleanup. After cleanup, all new files remained readable and the replaced files were gone.

| Metric | Before | After |
| --- | ---: | ---: |
| Gallery processing | 1,101 ms | 726 ms |
| Product lock interval | 554 ms | 151 ms |
| Peak PHP memory | 149.02 MiB | 35.19 MiB |
| Storage calls during the product lock | 384 | 0 |

## Локальный запуск

Запустите окружение:

```powershell
docker compose up --build
```

Для просмотра журналов долгоживущих процессов используйте
`docker compose logs queue scheduler`. Чтобы выполнить разовую локальную
команду, запустите из `backend/` `php artisan queue:work redis` или
`php artisan schedule:run`. Redis должен быть доступен, а значения в
`backend/.env` — настроены.

Не храните учётные данные production Redis в `.env.example`, файлах Compose или
документации.
