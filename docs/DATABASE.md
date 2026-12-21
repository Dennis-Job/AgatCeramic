# База данных

Справочник описывает основные таблицы, связи и ограничения AgatCeramic. Точную схему
устанавливают [миграции](../backend/database/migrations/). Порядок проверок PostgreSQL описан в
[CI](CI.md#наборы-тестов-backend).

## Core

### users

Администраторы.

TASK-020 adds these `users` fields:

- `name`;
- `email` (unique);
- `password` (one-way hash);
- `status`: `active` or `blocked`;
- `last_login_at`;
- timestamps.

Roles and permissions are introduced in TASK-022 and TASK-023. Administrative HTTP
endpoints require a valid active administrator session; individual authorization policies
are enforced by Laravel policies added in TASK-024.

TASK-A122 добавляет внутреннее поле `admin_session_version` с начальным значением `0`.
Вход сохраняет версию в сессии, а каждый переход статуса увеличивает её в транзакции.
Старая сессия без версии считается сессией версии `0`. При блокировке из штатной
таблицы `sessions` удаляются записи сотрудника по `user_id`. Проверка версии действует
и при хранении сессий вне этой таблицы.

### roles

Роль имеет уникальные `name` и `slug`, необязательное `description` и даты создания и изменения.
`RoleSeeder` создаёт базовые роли. `PermissionSeeder` назначает им права по исходной матрице.
[Матрица прав](../backend/database/seeders/PermissionSeeder.php).

### permissions

Granular permissions. TASK-023 stores a human-readable unique `name`, a stable unique
`code` in the `module.action` format, an optional `description`, and timestamps. Permissions
are granted only through roles; users do not receive direct permission assignments.

### role_permissions

Many-to-many assignment of permissions to roles. The composite primary key prevents duplicate
assignments; deleting a role or permission removes its pivot rows.

### user_roles

Many-to-many assignment of staff accounts to roles. The composite primary key prevents duplicate
assignments; deleting a staff account or role removes its pivot rows.

## Catalog

### categories

- id
- parent_id
- name
- slug
- description
- sku_prefix (server-owned one- or two-digit root type code inherited by descendants)
- image_id
- is_parent
- is_active
- sort_order
- timestamps

`image_id` is a nullable foreign key to managed `media` (`kind=image`). The Media Library migration
refuses any pre-existing non-null placeholder because its old value has no defined file mapping.
The admin API accepts `image_id` and ordered `document_ids`; deleting an attached media file is
rejected until these references are removed. Category SEO is intentionally absent
from this table; `TASK-100` (Phase 8) owns it through the separate `seo_metadata` layer.

Root categories receive `sku_prefix` values `1` through `99`, excluding `10`, `20`, ..., `90`;
descendants inherit the same value. The allocation order is therefore `1`–`9`, `11`–`19`,
`21`–`29`, and so on. Moving a subtree to another root updates its prefix for future product
creation but never rewrites existing product SKUs.

### catalog_counters

Concurrency-safe transactional counters used for category type prefixes and the global six-digit
product number. Counter rows are locked before incrementing, so parallel product creation cannot
issue the same number.

### attribute_groups

Группы характеристик.

### attributes

TASK-033 creates the shared attribute catalogue. An attribute can belong to an optional
attribute group and has a stable unique `name` and `slug`. TASK-041M completes `type` with
`string`, `text`, `integer`, `decimal`, `boolean`, `select`, `multiselect`, and `date`.
The former unrestricted `number` type is migrated to `decimal`; legacy numeric JSON strings are
converted to JSON numbers in the same migration. Attributes also have an optional display `unit`,
flags for filtering and product-page visibility (`is_visible_on_product_page`, true by default),
and `sort_order`. Requiredness belongs to each `category_attributes` assignment in the Phase 3.1
target model, not to the global attribute definition. The old `attributes.is_required` column is
legacy migration state and is no longer writable through the API. Choice types keep values in
`attribute_options`.

Характеристики.

### attribute_options

Each option belongs to one attribute and stores a stable per-attribute `value`, a human-readable
`label`, and `sort_order`. Attribute deletion cascades to its options; deleting an attribute group
keeps its attributes and clears their group reference.

Product JSON values must remain valid for the current attribute type. Legacy variant values remain
covered by the same validation only during migration. Choice values
refer to the stable option `value`, not the option row ID. Type and option replacement uses a
reject-on-conflict policy: compatible conversions, option additions, label/order changes, and
removal of unused option codes are allowed; a change that invalidates any stored product or legacy variant
value returns `422` without mutating the definition or audit trail. Definition writers lock assigned
categories in ID order before products and the attribute row, and value writers repeat semantic
validation inside their transaction. Attributes with stored values cannot be deleted.

Value shapes are strict: `string` is non-empty and at most 255 characters, `text` is non-empty and
at most 10000 characters, `integer` is a
JSON integer, `decimal` a finite JSON number, `boolean` a JSON boolean, `select` an option code,
`multiselect` a non-empty unique array of option codes, and `date` is a valid
calendar date formatted as `YYYY-MM-DD`.

Colors intentionally use the ordinary `select` model instead of a separate attribute type: the
option label is the human-readable color name and its option code may be a HEX value such as
`#A1B2C3`.

Значения select/multiselect.

### category_attributes

Defines which characteristics a category uses, their assignment-specific `is_required` flag, and
their display order. Inactive drafts may omit required values; activation requires every required
assignment to have a valid product value.

### brands

Бренды. TASK-035 хранит уникальные `name` и `slug`, необязательное описание,
двухбуквенный ISO 3166-1 alpha-2 `country_code` страны происхождения, будущую ссылку
`logo_id` и флаг `is_active`.

`logo_id` is a nullable foreign key to managed `media` (`kind=image`). The Media Library migration
refuses any pre-existing non-null placeholder. Ordered brand documents use
`brand_media_documents`; `logo_id` is never used as a document association. Brand SEO columns are intentionally
absent; `TASK-100` (Phase 8) owns brand metadata through the separate `seo_metadata` layer.

### products

Phase 3.1 makes `products` the only sellable catalogue entity. In addition to required
`category_id`, optional `brand_id`, name, unique URL-safe slug, optional description, activation
state, and timestamps, each product owns a globally unique SKU, optional globally unique article
number and barcode, required controlled sale unit, current and optional old price, and stock.
New SKUs are immutable server-generated `<type><NNNNNN>` strings. The one- or two-digit `type`
comes from the product category's root prefix; `NNNNNN` comes from the locked
`catalog_counters.product_sku_number` row and is global across all category types. Generated SKUs
therefore contain seven or eight digits and never start with zero. Counter allocation is
transactional, skips an already occupied legacy identifier, and never uses `MAX(products.sku) + 1`.
Previously issued identifiers are preserved without reformatting.
The supported units remain `piece`, `square_meter`, `linear_meter`, `package`, `kilogram`, `liter`,
and `set`. Each product owns its own attribute values and images. Categories cannot be deleted while
referenced by products; deleting a brand clears the optional reference. Commercial columns remain
nullable at database level only for unconverted legacy rows; Admin create/update and activation
enforce the standalone-product contract.

`products.stock_quantity` uses PostgreSQL `integer`. Admin product writes and
XLSX product imports accept whole quantities from 0 to 2147483647 inclusive
for every sale unit. Historical product records can still contain `NULL`.

Поиск в Admin использует PostgreSQL GIN-индекс `products_admin_search_trgm_index`
для подстрок в названии, slug, SKU, артикуле и штрихкоде. Для поиска по имени
коллекции PostgreSQL может использовать существующий индекс по `collection_id`.
Миграции нужен доступ к `pg_trgm` в `public`. Если расширение ещё не установлено,
его создаёт роль миграции с правом `CREATE` на базу или заранее устанавливает
владелец базы. Транзакционное построение индекса блокирует запись в `products`
до завершения, поэтому его выполняют в окно обслуживания. Откат удаляет индекс
и сохраняет расширение. [Замеры и проверка планов](ADMIN_PRODUCT_QUERY_PERFORMANCE_2026-11-25.md).

### product_variants

Legacy-only storage during Phase 3.1 migration. Existing rows are expanded into standalone products
by an idempotent command with explicit dry-run and apply modes. The command reports identifier,
attribute, image, and grouping conflicts before writes. Nested-variant API writes are removed; only
the migration command may update conversion markers until reconciliation is accepted and cleanup is
authorised. `catalog:migrate-standalone-products` defaults to dry run, `--apply` converts rows,
and verified converted rows are removed with `--apply --finalize`. After the accepted reconciliation,
the explicitly invoked migration in `database/finalization-migrations` refuses non-empty legacy storage
and then drops both legacy variant tables; it is intentionally excluded from the ordinary migration path.

### product_attribute_values

TASK-038 stores one JSON value per product and category-assigned attribute. The product and
attribute pair is unique; deleting a product removes its values. Attribute deletion is restricted
while a value exists.

Значения характеристик.

### product_variant_attribute_values

Legacy-only values consumed by the Phase 3.1 migration. Their values are merged with the former
parent product values when creating each standalone product; a conflict is reported and never
silently resolved. This table is removed together with `product_variants` by the opt-in finalization migration.

Category reassignment and category-attribute replacement use a reject-on-conflict policy. A product
cannot move while it uses an attribute absent from the destination. Requiredness gates activation,
not inactive draft persistence. An assigned attribute cannot be detached while category products
use it. Writers repeat assignment validation inside the transaction.

### product_images

TASK-039 stores product-owned image metadata: public-disk path, MIME type, byte size, optional
alt text, primary-image flag, and sort order. Image files use generated names under
`product-images/{product_id}`; deleting a product cascades to its image records.

Изображения.

### product_relations

TASK-040 stores directed `related` or `recommended` relationships between products with sort
order. The source/product/type combination is unique; deleting either product cascades to its
relations.

Связанные/рекомендуемые товары.

### product_groups

Variation-family metadata with a unique stable `code` and display `name`. A group has at least two
standalone products through `product_group_members` and one or more ordered axis attributes through
`product_group_axes`. Ordered local-only roles are stored in
`product_group_individual_attributes` (group/attribute composite primary key, restrictive attribute
FK, cascading group FK, reverse attribute index). Each product may belong to at most one group.
Members must share category and brand and fill all axes; duplicate axis tuples are allowed for
different SKU. Axis attributes must be assigned to the category and must be scalar; `text` and
`multiselect` can be individual roles but not axes. The two role lists are disjoint. Remaining category
attributes are shared and equal across members. Membership/group writes validate and lock all
affected products atomically. Updating one member changes axis and individual values only for that
member, while shared rows (including clear operations) synchronize across all members. Product groups are
independent of `product_relations`.

Product updates and group composition changes serialize on the product rows. Creating or updating a
group locks the proposed members by ascending product ID before validating their categories and brands.
Updating an existing group locks the group before its proposed members. A product update locks its
category rows first, then reloads and locks the product. Under PostgreSQL's `READ COMMITTED` isolation,
the subsequent plain membership `SELECT` sees any group that committed while the product update waited.

## Orders

### carts

Анонимная корзина. Содержит внутренний идентификатор, уникальный `token_hash` (HMAC-SHA-256 от
256-битного bearer-токена), `expires_at`, nullable `checked_out_at` и timestamps. Новый токен
выдаётся через `POST /cart` или через GET без токена в режиме совместимости. Клиент хранит
токен и передаёт его в заголовке `X-Cart-Token`. В БД хранится только HMAC. Поиск владельца использует unique index
`token_hash`, а bounded cleanup — составной index (`expires_at`, `id`).

Новая пустая корзина получает configurable empty TTL. Успешное добавление/изменение позиции продлевает
abandoned TTL; удаление последней позиции снова применяет empty TTL. Checkout под row lock очищает
позиции, устанавливает `checked_out_at` и checked-out TTL, после чего корзину нельзя переиспользовать
для новых позиций. Миграция существующих строк необратимо HMAC-ирует raw `token`: legacy-корзины с
позициями получают abandoned TTL от прежнего `updated_at`, пустые — empty TTL. Уже вышедшие за этот
срок становятся недоступны сразу и удаляются ближайшим cleanup batch. Rollback требует восстановления
pre-migration backup, потому что исходный bearer-токен из HMAC восстановить нельзя.

### cart_items

Позиции корзины: `cart_id`, `product_id`, `quantity` и timestamps. Пара (`cart_id`, `product_id`)
уникальна, поэтому один товар представлен только одной позицией с агрегированным количеством. Обе
внешние связи каскадно удаляют позиции при удалении корзины или товара. Цена здесь намеренно не
сохраняется: checkout в Phase 5 читает и фиксирует актуальную цену в `order_items`.

### customers

Минимальная техническая запись покупателя без регистрации: `id`, nullable unique `phone`
в каноническом формате, `last_order_sequence` и timestamps. Один телефон означает одного
клиента независимо от ФИО/email. Контактные снимки остаются в заказах.
UPSERT телефона блокирует существующую запись даже при конкурентной очистке телефона;
последующее увеличение счётчика выполняется в той же checkout-транзакции.
После удаления/обезличивания последнего связанного заказа телефон очищается в той же
транзакции под блокировкой клиента. Пустая техническая запись сохраняет ID/счётчик:
их нельзя повторно использовать. Следующая покупка после очистки получает новый ID.

### orders

Заказ хранит уникальный `order_number` длиной до 64 символов, контакты и адрес клиента, необязательный
комментарий, начальные `status`/`payment_status`, серверный `total_amount`, а также `created_at`,
`paid_at` и `completed_at`. Контакты являются PII и не возвращаются в ответе на создание заказа.
Новые номера — `customer_id-customer_order_sequence` (например, `124-3`). Обе части —
положительные целые; nullable FK `customer_id` с restrictOnDelete и nullable bigint
`customer_order_sequence` образуют уникальную пару. Null сохраняет совместимость со
старыми/обезличенными заказами. Старые номера `AC-*` не меняются и не участвуют в счётчике.
При обезличивании FK/суффикс очищаются вместе с PII, а номер заменяется на `ANON-*`.
Rollback миграции нумерации разрешён только до первого выделенного номера; после него
необходимо сохранять схему и счётчики даже при откате кода, чтобы не переиспользовать ID.
`status` — код из серверного каталога `order_statuses`; деактивация статуса не изменяет уже созданные
заказы, но запрещает новые переходы к нему. `payment_status` — отдельный ограниченный набор кодов
`not_paid`, `pending`, `paid`, `refunded`, `partially_paid`; новый заказ получает `not_paid`.
Ручная регистрация хранит nullable `payment_amount`, `payment_method`, `payment_reference` и `paid_at`.
Для подтверждённой, частичной или возвращённой оплаты эти значения фиксируют единый текущий платёжный
снимок; для `not_paid` и `pending` они очищаются. Полная сумма совпадает с `total_amount`, частичная
меньше него; это не меняет самостоятельный workflow `status` заказа.
Почтовые доставки фиксируются в `order_mail_deliveries` в той же транзакции.
Queued job читает уже сохранённые immutable `order_items` snapshots после commit
и не меняет заказ.

Индекс `orders(created_at)` поддерживает выборку дашборда по диапазону дат
создания для всех статусов. Границы периода передаются в UTC.

Индекс `orders(payment_status, paid_at)` поддерживает выборку полностью
оплаченных заказов по диапазону дат оплаты. Новые значения `paid_at` хранятся
в UTC. Admin исторически отправлял дату оплаты в UTC. Для записей от других
старых клиентов сохранённое значение интерпретируется как UTC, поскольку
исходное смещение в столбце не хранится. Миграция индекса сохраняет данные заказов.

Lifecycle direct PII, order number, payment reference, comments, history и коммерческого остатка
определён в [`PERSONAL_DATA_LIFECYCLE.md`](PERSONAL_DATA_LIFECYCLE.md). `TASK-A044` добавляет
`anonymized_at` и `commercial_retention_until`; поля direct PII становятся nullable, потому что
анонимизированный коммерческий остаток не содержит имя, телефон, email, адрес, комментарий,
payment reference или прежний публичный номер. `order_items` остаются только при утверждённом
`retain_commercial`; при `delete_all` aggregate удаляется целиком. Production apply всё ещё
запрещён, пока не заполнен operational approval block ADR-014 и disposition не выбран явно.

### order_mail_deliveries

Одна запись на `(order_id, recipient)`; `recipient` ограничен `admin`/`customer`.
FK `order_id` удаляется каскадно. Статус ограничен `pending`/`sent`/`skipped`;
хранятся attempts, last_dispatched_at, last_attempted_at, sent_at и timestamps.
Индекс `(status, last_dispatched_at)` обслуживает bounded recovery. Таблица
не содержит email, контактных данных или копий письма. Блокировки при отправке
берутся в порядке order → delivery, согласованном с retention. Обезличенный
заказ пропускается; старые заказы миграция не ставит в очередь.

### order_statuses

Управляемый каталог статусов заказа: стабильный уникальный `code`, русское `name`, уникальный
`sort_order`, флаги `is_active`, `is_terminal` и `sets_completed_at`. Базовые записи создаются миграцией:
`new`, `processing`, `awaiting_clarification`, `confirmed`, `awaiting_payment`, `paid`, `picking`,
`shipped`, `completed`, `cancelled`. Коды `completed` и `cancelled` терминальны; только `completed`
устанавливает дату завершения.

С 2026-11-09 `awaiting_payment` и `paid` сохранены для старых заказов/истории, но недоступны
для новых переходов (`is_selectable: false` в API). Их `is_active` сохраняется, чтобы старые
заказы продолжали входить в очередь «В работе». Оплата хранится отдельно в `payment_status`.
Схема и существующие данные не меняются; миграция не требуется.

### order_items

Immutable snapshot: nullable `product_id` (`nullOnDelete` сохраняет историю при удалении товара),
`product_name`, `product_sku`, `unit_price`, `quantity` и `line_total`. Коммерческие значения не
меняются после checkout и не читаются повторно из каталога.

Для отчёта TASK-113 новые позиции сохраняют `catalog_product_id`,
`catalog_category_id`, `catalog_category_name`, `catalog_brand_id` и
`catalog_brand_name`. Идентификаторы снимка хранятся без внешних ключей и
сохраняются при удалении товара, категории или бренда. Отсутствие
`catalog_product_id` обозначает старую позицию. Для неё категория и бренд
определяются по текущей связи `product_id`, если она доступна. Индекс по
`order_id` поддерживает выборку позиций заказов, отобранных по дате оплаты.

### order_status_history

Append-only история фактических переходов статуса заказа: обязательные `from_status`, `to_status` и
`occurred_at`, ссылка `actor_id` с `nullOnDelete` и `actor_snapshot` с именем сотрудника на момент
действия. Она пишется в той же транзакции, что и смена статуса, и не создаётся при повторном выборе
текущего статуса. Отдельный индекс поддерживает постраничное чтение истории одного заказа в
хронологическом порядке. Эта доменная история не дублирует payment audit и будущие комментарии.

### order_comments

Неизменяемые внутренние комментарии к заказу: `order_id`, nullable `author_id` с `nullOnDelete`,
`author_snapshot`, текст `body` и `created_at`. Текст не дублируется в audit payload или обычных
логах. Индекс `(order_id, created_at, id)` поддерживает хронологическое постраничное чтение;
редактирование и удаление записей не предусмотрены.

## Contacts

### contact_requests

Обратные звонки и email requests. TASK-080 создаёт начальный общий контур: `type`, nullable
`name`/`phone`/`email`/`message`, server-assigned `source` и timestamps. Для публичного обратного
звонка сохраняются только `type=callback`, нормализованные имя и телефон; для email-запроса —
`type=email`, нормализованные имя, email и сообщение; для партнёрского обращения — `type=partner`
и все четыре поля контакта. Во всех случаях `source=website`; клиент не может передать тип или
источник. TASK-084 добавляет server-managed `status` (по умолчанию `new`) и `completed_at`;
terminal-статусы не допускают дальнейших переходов.
TASK-083 добавляет nullable `assignee_id` с `nullOnDelete` и `assigned_at`; назначаться
может только активный сотрудник с правом `contacts.manage`. Назначение или снятие назначения пишет
аудит без PII и не изменяет состояние будущего workflow.

### contact_request_comments

Неизменяемые внутренние комментарии: `contact_request_id`, nullable `author_id` с `nullOnDelete`,
`author_snapshot`, `body` и `created_at`. Индекс `(contact_request_id, created_at, id)` поддерживает
хронологическое постраничное чтение. История переходов хранится отдельно в
`contact_request_status_histories` с начальным/целевым статусом, снимком автора и `occurred_at`.

### callback_mail_deliveries

Устойчивые задачи писем по новым обратным звонкам, партнёрским и email-обращениям: FK `contact_request_id` с
`cascadeOnDelete`, получатель `admin` или `customer`, статус `pending`/`sent`/`skipped`,
число попыток, время dispatch/attempt/success. Unique `(contact_request_id, recipient)`
защищает от повторного создания; `(status, last_dispatched_at)` поддерживает recovery.
Контактные данные и тексты SMTP-ошибок не копируются. Очередь содержит только ID;
успешная доставка отмечается под row lock. Удаление обращения удаляет задачи;
после обезличивания письма не отправляются. Callback без телефона пропускается;
partner/email без валидного email пропускаются для обеих доставок.
У callback создаётся только `admin`, legacy `customer` пропускается.
У partner/email создаются обе независимые доставки; значения контактов
читаются из обращения и настроек в момент выполнения job.

Обращение, comments и workflow history удаляются как единый lifecycle aggregate по матрице из
[`PERSONAL_DATA_LIFECYCLE.md`](PERSONAL_DATA_LIFECYCLE.md). Bounded service повторно проверяет
`completed_at` и active legal hold под транзакционной блокировкой; missing terminal timestamp и
active requests старше review threshold попадают в техническую exception queue без текста запроса.

## Personal-data retention evidence

`retention_legal_holds` хранит только scope, технический record ID, номер дела, основание, владельца,
`started_at`, `review_at` и release time. PostgreSQL запрещает scope вне `orders`/`contacts`, review
позже 90 дней и второй активный hold для одной записи.

`retention_exceptions` — операционная очередь missing T0 и overdue active review. Она не содержит
контактов, адресов, комментариев или snapshots. Повторное обнаружение обновляет только техническое
время; закрытие требует отдельного решения владельца процесса.

`retention_executions` — append-only результат каждого dry-run/apply/replay: policy version, UUID
batch, scope/action, cutoff, mode/status, агрегированные counts, failure code и service identity.
`retention_tombstones` — append-only реестр необратимых действий с UUID, техническим record ID,
версией HMAC key и keyed fingerprint; исходная PII и обратимое соответствие отсутствуют. PostgreSQL
triggers запрещают `UPDATE`/`DELETE` обеих evidence-таблиц. Restore replay сверяет HMAC до mutation,
чтобы не применить старый tombstone к переиспользованному ID.

## Content

### pages

`TASK-091`: самостоятельные информационные страницы с уникальным URL-safe `slug`, заголовком,
текстовым `body` и флагом `is_published` (по умолчанию `false`). Публичная выборка индексируется
по публикации и ID. HTML не исполняется: тело хранится и отдаётся как обычный текст; клиент должен
выводить его с экранированием. Изменения и удаление фиксируются в audit trail без текста страницы.

Мини-каталог хранит вкладки и упорядоченные ссылки `product_id` в `pages.blocks`
и `pages.published_snapshot`. При чтении страницы загружаются актуальные карточки
товаров, доступных в публичном каталоге. Удаление товара исключает карточку с
витрины. Редактор сохраняет позицию до её удаления или замены менеджером. Старые
блоки и карточки без привязки читаются без миграции. Сохранённые в старом формате
медиа по-прежнему учитываются при проверке использования.

### banners

`TASK-092`: отдельные баннеры с заголовком, необязательными кратким текстом, URL изображения и
парой `link_label`/`link_url`. `is_published=false` по умолчанию; публичная выборка отдаёт только
опубликованные записи по ID. Пока `TASK-096` не создал медиатеку, изображение указывается как
внешний HTTP(S) URL; сервер его не скачивает. `TASK-096` добавляет `image_media_id` с FK к
медиатеке, сохраняя прежние URL как legacy fallback. При выборе управляемого изображения
`image_url` очищается, а публичный ответ отдаёт URL файла медиатеки. Баннеры не задают порядок и состав
слайдеров (`TASK-093`). Создание, изменение и удаление фиксируются в audit trail без содержимого.

### sliders

`TASK-093`: именованная подборка баннеров с уникальным URL-safe `slug` и флагом
`is_published=false` по умолчанию. Слайдер управляет только составом и порядком;
баннеры остаются самостоятельными записями. Публичный запрос возвращает только
опубликованный слайдер и опубликованные баннеры.

### slider_banner

Связь слайдера с баннером хранит положительную `position`. Пары `slider_id`/`banner_id`
и `slider_id`/`position` уникальны. Удаление баннера или слайдера удаляет только связи.
Изменения подборки и публикации записываются в audit trail без содержимого баннеров.

### stores

`TASK-094`: магазин хранит название, адрес, необязательный телефон и флаг публикации.
Телефоны магазина, обращений, заказов и настроек сайта записываются канонически:
`+7` и десять цифр без разделителей; маска `+7 (xxx) xxx-xx-xx` применяется в UI.
`site_settings.phones` сохраняет JSON-массив для совместимости, но новое значение
содержит не более одного номера; `[]` означает отсутствие телефона. Исторические
данные проверяются отдельной безопасной командой, без автоматической data migration:
[нормализация телефонов и порядок восстановления](PHONE_NUMBER_NORMALIZATION.md).
Новая запись создаётся черновиком. Публичный API возвращает только опубликованные магазины.
Удаление магазина каскадно удаляет его часы работы; изменение и удаление фиксируются в audit trail
без адреса и телефона.

Необязательный `image_media_id` ссылается на публичное изображение из медиатеки.
Внешний ключ запрещает удаление файла, пока он привязан к магазину.
`map_embeds` хранит JSONB со ссылками для встраивания Яндекс Карт, 2ГИС и Google Maps.
Миграция добавляет nullable-поля, сохраняет ранее внесённые адреса и расписания
и при откате удаляет новые привязки и настройки карт.

### store_working_hours

`TASK-095`: семь строк на магазин, по одной на каждый день недели (1 — понедельник,
7 — воскресенье). Уникальность пары `store_id`/`weekday`, диапазон дней и согласованность
интервала защищены PostgreSQL constraints. Закрытый день
не имеет времени открытия и закрытия; для открытого дня интервал задаётся в локальном
времени магазина в формате `HH:mm`, начало строго раньше конца. Пересечение полуночи
в этой версии не поддерживается. Новому магазину создаётся семь закрытых дней.
Расписание заменяется целиком в одной транзакции; действие фиксируется в audit trail.

### site_settings

`TASK-090` хранит единственную строку `id=1` с публичными реквизитами продавца и отдельно
банковскими полями. `publish_bank_details=false` по умолчанию; публичная проекция отдаёт банковский
блок только после явного включения и проверки полноты полей. Служебные согласования в эту таблицу
не входят.

Email разделены по назначению: существующий `email` остаётся публичным клиентским
адресом; nullable `partner_email` публикуется для страницы сотрудничества;
nullable `notification_email` используется только внутри приложения для доставки
уведомлений и в защищённом admin API. Миграция `2026_10_21_000002` добавляет два
поля, сохраняет исходный email и копирует его в начальный адрес уведомлений.

### legal_document_versions

Версии оферты, политики ПДн и согласия хранят `type`, уникальную в пределах типа `version`, полный
текст, автора и `published_at`. Запись текста после создания не редактируется через API. Публичный API
читает только последнюю опубликованную версию выбранного типа.

### compliance_approvals

Admin-only append-only решения по ADR-014: роль согласующего, его имя, решение, дата, ссылка на
опубликованную версию политики ПДн и администратор, записавший решение. PostgreSQL trigger запрещает
изменение и удаление записи; действия дополнительно фиксируются в `audit_logs` без имени и текста.
Записи сами по себе не меняют production safe defaults.

### media

`TASK-096` хранит тип (`image`/`document`), случайный storage path на public disk, MIME, размер,
название, необязательный alt и размеры изображения. Для каждого изображения создаётся WebP
thumbnail до 320×320; обе storage paths удаляются через durable cleanup после удаления записи.
Допустимы JPEG/PNG/WebP до 10 MiB и PDF до 20 MiB. `categories.image_id`, `brands.logo_id` и
`banners.image_media_id` — nullable FK с `RESTRICT ON DELETE`. Связанные документы имеют отдельные
таблицы `category_media_documents` и `brand_media_documents` с порядком и FK. Удаление медиа,
на которое есть ссылки, возвращает validation error; при замене ссылки старый файл остаётся в
библиотеке для повторного использования. Старые внешние banner URL сохраняются до явной замены.

## SEO

### seo_metadata

`TASK-100` хранит переопределения title, description, og_title, og_description
и og_image_media_id для товаров, категорий и брендов. Каждая запись имеет
ровно один из внешних ключей `product_id`, `category_id`, `brand_id`. PostgreSQL
проверяет это ограничение, а уникальность каждого ключа ограничивает сущность
одной записью. Удаление владельца каскадно удаляет его SEO. Внешний ключ и индекс
по `og_image_media_id` защищают назначенный файл от удаления из медиатеки.

Миграция создаёт пустую таблицу. В схеме товаров, категорий и брендов нет
исторических полей для переноса. Витрина вычисляет значения по умолчанию при
отсутствии переопределений. [Доступ и операции](API.md#seo-каталога).

`TASK-101` добавляет nullable `canonical_path` длиной до 1024 символов.
Новая колонка хранит только переопределения. У существующих записей значение
равно `null`, поэтому витрина продолжает вычислять автоматический путь.

`TASK-103` добавляет nullable `robots` с ограничением на четыре сочетания
`index` / `noindex` и `follow` / `nofollow`. Значение `null` включает
автоматическое правило витрины. Миграция добавляет колонку без изменения
сохранённых SEO-полей.

### redirects

`seo_redirects` stores manual permanent redirects with one unique
`source_path` and a distinct `target_path`. Both paths are local to the
storefront. Administrative writes are audited.

`seo_redirect_aliases` stores each previous public path with one foreign key
to its owning product, category, brand, product collection, CMS page or
slider. PostgreSQL enforces the single owner. The owner is recorded in the
slug change transaction. Its current published address resolves the alias
in one step. Deleting the owner cascades to its aliases. Both tables start
empty. [Operations and precedence](API.md#seo-редиректы).

## Analytics

Не хранить избыточные PII ради аналитики.

Для финансовой аналитики основными датами являются:

- order.created_at;
- order.paid_at;
- order.completed_at.

## Import/export

### product_imports

TASK-051 stores durable status for queued product workbook imports. The record contains the initiating
admin `user_id`, original filename, private disk/path, status, attempt and result counters, a bounded
failure summary, and lifecycle timestamps. The uploaded XLSX is temporary and is deleted after
successful processing or final queue failure; the status record remains available for polling and
operational history. Deleting the initiating account nulls `user_id` without exposing the import to
another employee.

## Audit

### audit_logs

TASK-025 creates the append-only audit trail for material administrative actions.

- `actor_id` — nullable historical staff-account identifier. It deliberately has no database foreign
  key: deleting an account must not alter an immutable audit record;
- `action` — stable dot-notated code, for example `auth.login` or `admin-users.update`;
- `entity_type` and `entity_id` — optional target model class and identifier;
- `metadata` — optional minimal JSON context, sanitised before persistence;
- `actor_snapshot` — the actor name at the event time, retained if the account is later deleted or renamed;
- `entity_snapshot` — an allowlisted identity snapshot for the event target: employee name/email,
  role name/slug, permission name/code, catalog title/SKU, image parent/product identifiers,
  order number, or import identifier;
- `occurred_at` — event time.

The audit payload must never contain passwords, tokens, contact details, names, addresses, or
other unnecessary PII. Models do not write audit records themselves: application services record
explicit action codes and an allowlisted minimal context through `AuditLogService`.

Snapshots are an explicit exception for administrative-account identification: they preserve only
the fields listed above so that material actions remain understandable after a target is deleted.
They are retained for five years and then deleted with the audit record.

The 2026-10-16 enrichment adds `metadata.changes` with safe `before`/`after` business
values and `metadata.values` for created/deleted catalog objects and access entities.
Employee personal-field and password changes retain field names only, without their values.
Catalog titles and technical SKU/barcode/article identifiers are explicitly allowlisted business
data; generic metadata still masks sensitive keys, email addresses and phone-like strings.
New historical role/permission labels come from saved state, never live reference lookups.
Legacy records are read without backfill. Import row changes carry `import_id`; their temporary
deactivation/reactivation is aggregated into one final mutation. Terminal import events retain
the submission actor snapshot if the employee account was deleted. No schema migration is needed.
See [stage 1 scope and checks](AUDIT_TRAIL_ENRICHMENT.md).

PostgreSQL permits only INSERT operations on `audit_logs`. Database triggers reject every UPDATE
and direct DELETE; the retention command is the sole exception, using a transaction-local database
setting that applies only while it removes records older than the approved retention period.
