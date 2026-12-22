# OpenAPI migration plan — version history

Редакции контракта перечислены от новой к старой. В записи редакции указаны изменения
и порядок перехода. Машиночитаемый контракт находится в [openapi.json](openapi.json),
пояснения к действующим операциям — в [API.md](API.md).

## v37.0 — Обложка бренда

### Breaking change

2026-12-22. В ответах управления брендами появились `cover_id` и `cover`,
в `GET /brands/{slug}` — `cover_url` и `cover_alt`. Клиентам со строгой закрытой
схемой ответа нужно обновить модели. Сначала применить миграцию
`2026_12_22_000001_add_cover_id_to_brands_table`, затем выпустить API, Admin и витрину.
Для существующих брендов поля обложки равны `null`. Старые запросы не меняют обложку.
[Контракт](API.md#бренды).

## v36.0 — Фото и карты магазинов

### Breaking change

2026-12-21. Ответы списка и карточки магазина дополняются полями `image_media_id`,
`image_url`, `image_alt` и `map_embeds`. Клиенты со строгой закрытой схемой
ответа должны обновить модели. Сначала применить миграцию и выпустить API, затем
Admin и витрину. [Контракт](API.md#магазины-и-часы-работы).

## v35.0 — Гармошка в редакторе страниц

### Breaking change

2026-12-17. Ответы со страницами и сохранённым предпросмотром могут включать
новый вариант блока `accordion`. Строгим клиентам нужно обновить модели
ответа. Сначала обновить API, затем Admin и витрину перед публикацией страниц
с этим типом блока. Миграций БД нет. [Контракт](API.md#v350).

## v34.0 — Форматирование текстовых блоков

### Breaking change

2026-12-17. Ответы со страницами и сохранённым предпросмотром могут включать
`text.data.content` в ранее закрытой схеме блока. Строгим клиентам нужно
обновить модели ответа. Поле `text.data.body` и запросы обычного текста
поддерживаются. Сначала обновить API, затем Admin и витрину. Миграций БД нет.
[Контракт](API.md#v340).

## v33.0 — Подборка существующих товаров

### Breaking change

2026-12-17. Ответы `GET /home-page`, `GET /pages`, `GET /pages/{slug}` и
`GET /admin/content-preview/{slug}` добавляют поле `tabs` в ранее закрытую
схему `catalog.data`. Строгим клиентам нужно обновить модели ответа. Вкладки
содержат актуальные карточки товаров в порядке, сохранённом в редакторе.

Редакция заменяет локальные варианты v32.6 и v32.7 до выпуска. Разворачивать API
вместе с обновлёнными Admin и витриной. Миграций БД нет. Карточку без привязки
можно заменить в редакторе. Версия маршрутов `/api/v1` сохраняется.
[Контракт](API.md#v330).

## v32.7 — Товарные действия в мини-каталоге

2026-12-16. Карточка мини-каталога может хранить ID товара. Публичный ответ и
сохранённый предпросмотр включают актуальные данные для перехода к доступному
товару и добавления в корзину. Сначала обновить API на всех узлах, затем Admin и
витрину. Миграций БД нет. Привязка старых карточек задаётся в редакторе страницы.
[Контракт](API.md#v327).

## v32.6 — Мини-каталог в контенте страниц

2026-12-16. Добавлены поиск по основному каталогу и копирование карточки в CMS.
Сначала обновить API на всех узлах, затем Admin и витрину. Миграций БД нет. Старые
блоки сохраняют заголовок и описание, на новой витрине отображаются только
заполненные вкладки. [Контракт](API.md#v326).

## v32.5 — Карусель брендов

2026-12-16. Добавлен `GET /catalog/brand-navigation`. Сначала обновить API,
затем витрину. Миграций БД нет. [Контракт](API.md#v325).

## v32.4 — Пагинация публичного каталога

2026-12-11. TASK-A133 описывает существующие поля `links` и `meta` ответа
`GET /catalog`. Витрина использует `meta.per_page` для расчёта числа товаров
в следующей порции. Обновлённая витрина совместима с действующим API
и текущей схемой БД.
[Контракт](API.md#публичный-каталог).

## v32.3 — Варианты мобильных фильтров каталога

2026-12-10. TASK-A124 добавляет `GET /catalog/filter-options` для запроса черновика
фильтров. Сначала обновить API на всех узлах, затем витрину. При совместном откате
сначала вернуть предыдущую версию витрины. Контракт `GET /catalog` совместим,
миграций БД нет. [Контракт](API.md#варианты-фильтров-каталога).

## v32.2 — Компактная выборка sitemap

2026-12-10. TASK-A123 добавляет `GET /seo/sitemap` для генерации XML в Nuxt.
Сначала обновить API на всех узлах, затем витрину. При совместном откате сначала
вернуть предыдущую версию витрины. Миграций БД нет. [Контракт](API.md#выборка-для-sitemap).

## v32.1 — Отзыв сессий при блокировке сотрудника

2026-12-10. TASK-A122 отзывает сессии сотрудника при блокировке. После разблокировки
требуется новый вход. Схемы запросов и ответов совместимы с v32.0.
Сначала применить миграцию `admin_session_version`, затем обновить все экземпляры API.
Отзыв сессий действует после обновления всех экземпляров. При откате приостановить
приём запросов и очистить административные сессии в используемом серверном хранилище
перед запуском предыдущей версии API.

## v32.0 — Границы делегирования прав сотрудников

### Breaking change

2026-12-09. TASK-A120 добавляет обязательные `can_update` и `can_delete` в закрытые
схемы ответов `/admin/users` и описывает `permissions` для собственной записи.
Строгим клиентам нужно обновить модели ответа. `GET /admin/users/roles`
возвращает только роли, доступные текущему пользователю для назначения. Запись за пределами
[границы делегирования](API.md#сотрудники) возвращает `403`.

Сначала выпустить API на всех узлах, затем Admin. Новая версия Admin читает оба признака
и использует отфильтрованный справочник. Миграций БД нет. При совместном откате сначала
вернуть предыдущий Admin. Если API откатывается, заранее убрать выданное делегатам
`admin-users.manage`, поскольку предыдущая серверная версия даёт этому праву полный охват.

## v31.1 — Запрет кеширования Admin API

2026-12-08. TASK-A111 добавляет `private` и `no-store` в `Cache-Control` ответов
по `/admin` и вложенным путям. Форматы запросов и ответов совместимы с v31.0.
Обновить правила прокси и CDN, удалить старые записи кеша Admin и выпустить API.
[Проверка прокси](OPERATIONS.md#кеширование-admin-api).

## v31.0 — Подтверждение смены учётных данных Admin

### Breaking change

2026-12-08. TASK-A110 требует `current_password` в каждом `PATCH /admin/auth/me`,
который меняет email для входа или задаёт новый пароль. Для имени прежний запрос
остаётся совместимым. Миграций БД нет. Выпустить API, затем сразу Admin. В интервале
между обновлениями старая форма получает `422` при попытке изменить учётные данные.

## v30.7 — Компактный список заказов Admin

2026-12-08. TASK-A109 добавляет `GET /admin/order-summaries` для списка и панели
уведомлений. Операция использует `orders.view` и фильтры полного списка.
Контракты `GET /admin/orders` и `GET /admin/orders/{order}` сохранены.
Миграций БД нет. Сначала обновить API, затем Admin. Для отката сначала вернуть
предыдущую версию Admin.

## v30.6 — Справочники для селекторов Admin

2026-12-08. TASK-A106 добавляет `GET /admin/brands/options` и необязательный
параметр `search` в `GET /admin/media`. Существующие клиенты могут использовать
полные записи брендов и медиатеки с теми же правами. Миграций БД нет. Сначала
обновить API, затем Admin. Для отката сначала вернуть предыдущую версию Admin.

## v30.5 — Счётчики уведомлений Admin

2026-12-07. TASK-A105 добавляет `GET /admin/notification-counts`. Операция
возвращает счётчики новых заказов и обращений по разрешённым разделам.
Существующие операции списков и счётчиков рабочих областей совместимы с v30.4.
Миграций БД нет. Сначала обновить API, затем Admin. Для отката сначала вернуть
предыдущую версию Admin, которая получает счётчики из метаданных списков.

## v30.4 — Пакетное изменение порядка фотографий товара

2026-12-07. TASK-A104 добавляет `PUT /admin/products/{product}/images/order`.
Операция принимает полный список фотографий и сохраняет порядок вместе с обложкой.
Существующие операции галереи сохраняют свой контракт. Миграций БД нет.

Сначала обновите API, затем Admin. Для отката API сначала верните предыдущую версию
Admin, которая использует поштучные `PATCH`. Сохранённый порядок совместим с обеими версиями.

## v30.2 — Explicit guest cart creation

2026-12-07. TASK-A102 добавляет `POST /cart` с ответом `201 CartResponse`.
Существующий `GET /cart` без токена сохраняет ответ `200` при включённом по умолчанию
`CART_LEGACY_GET_CREATES`. Токены, позиции и повтор checkout совместимы между
версиями. Миграций БД нет.

### Выпуск и откат

Сначала обновить все узлы API, затем витрину. Новая витрина вызывает GET только
с токеном и вызывает POST при первом добавлении. Старые вкладки работают в режиме
совместимости. В режиме `CART_LEGACY_GET_CREATES=false` GET без токена возвращает
`404` без записи. Переключение для поддерживаемых клиентов требует согласованного
завершения переходного периода и отдельной major-редакции контракта.
При откате безопасного режима вернуть `CART_LEGACY_GET_CREATES=true` на всех узлах
с обновлением кеша конфигурации. Это сохраняет оба потока. Подробности и критерии
в [спецификации TASK-A102](superpowers/specs/2026-12-07-guest-cart-read-create-design.md).

## v30.1 — Guest cart and checkout cache control

2026-12-03. Успешные `GET /cart` и `POST /orders`, включая идемпотентный повтор,
передают `Cache-Control: private, no-store`. Обновление совместимо с HTTP-клиентами
v30.0 и не требует миграций данных. При развёртывании проверить, что прокси и CDN
соблюдают заголовок и исключают эти операции из принудительного кеширования.

## v30.0 — Catalog filter display limit

Date 2026-12-02. TASK-120 adds a saved appearance setting for the initial
number of options shown per catalog attribute filter.

### Breaking change

Closed public and admin `/site-appearance` responses include `data.filters`.
The saved-draft `/admin/content-preview/{slug}` response includes `data.appearance.filters`.
Regenerate strict v29.6 validators and clients for these responses. The base path stays `/api/v1`.

### Rollout and rollback

Deploy the API and regenerated validators before enabling editing in Admin.
The optional admin PATCH `filters` object accepts a nullable `visible_options_limit`.
Existing appearance drafts and snapshots resolve to `null` and show all options.
Storage uses the existing home appearance JSON. Older API releases ignore the setting
and can remove it from the draft when saving through the legacy home editor.

## v29.6 — Catalog sales report

Date 2026-12-02. TASK-113 adds `GET /admin/analytics/catalog-sales` under
`/api/v1`. It uses `analytics.view` and ranks categories, brands or products
by the value of lines from fully paid orders in the selected Moscow month.

Apply `2026_12_01_000003_add_catalog_snapshot_to_order_items_table` before
releasing the API, then deploy Admin. New checkout lines capture catalog
identifiers and names. Existing lines use the current catalog when available.
Keep the columns during an application rollback to preserve captured attribution.
Rolling back the migration drops the attribution snapshot and the order-item index.

## v29.5 — Monthly analytics report

Date 2026-12-01. TASK-112 adds `GET /admin/analytics/monthly-report?month=YYYY-MM`
under `/api/v1`. The operation uses `analytics.view` and returns order and paid
sales aggregates for the full selected Moscow calendar month. It reuses the
order indexes from v29.3 and v29.4. Deploy the API before the Admin tab.

## v29.4 — Paid sales dashboard

Date 2026-12-01. TASK-111 adds `GET /admin/analytics/paid-sales` under `/api/v1`.
It uses `analytics.view` and returns counts and decimal RUB amounts for
currently fully paid orders grouped by payment date in Moscow. Payment
registration now normalizes `paid_at` to UTC and returns its UTC representation
in the existing RFC 3339 field.

Apply `2026_12_01_000002_add_paid_at_index_to_orders_table` before releasing
the API, then deploy Admin. Rolling back the index preserves order records.
Historical timestamps are interpreted as UTC under the Admin submission convention.

## v29.3 — Order dashboard

Date 2026-12-01. TASK-110 adds `GET /admin/analytics/orders` under `/api/v1`.
The new operation uses the existing `analytics.view` permission and returns
aggregate order counts for the current Moscow day, week or month through today.
Existing order endpoints retain their contract.

Apply `2026_12_01_000001_add_created_at_index_to_orders_table` before releasing
the API, then deploy Admin. Rolling back the index preserves all order data.

## v29.2 — SEO AI drafts

Date 2026-12-01. TASK-106 adds two Admin operations under `/api/v1` for
checking availability and generating title and description drafts. Existing
SEO routes and response schemas retain their contract. There is no database
migration. Deploy the API before enabling generation via the
[local model configuration](ENVIRONMENT.md#локальная-модель-для-seo-черновиков).

## v29.1 — SEO redirects

Date 2026-12-01. TASK-104 adds public redirect lookup and manual management
with `seo.manage`. A previously published slider URL may return `301`
with a relative API `Location`. The API base stays `/api/v1`.

Apply `2026_11_30_000003_create_seo_redirects_tables` before starting the
updated API and queue workers. Then release Admin and Client. Both tables
start empty and capture changes made after deployment. Keep the tables
during an application rollback so the rules and history can be recovered.
Export them before rolling back the migration if the data is needed.

## v29.0 — catalog robots directives

Date 2026-11-30. TASK-103.

### Breaking change

Closed responses for catalog, category and brand listings, managed SEO in
public profiles and the active category, and Admin SEO detail include `robots`.
Regenerate strict v28 response validators. The API base stays `/api/v1`.

### Client migration

Admin writes may omit `robots` to preserve its stored value. Send `null` to
restore the automatic policy. Public detail and listing responses use null for
the automatic policy. The storefront treats a missing key from older responses
as automatic. Sitemap excludes `noindex,follow` and `noindex,nofollow`.

### Rollout and rollback

Apply `2026_11_30_000002_add_robots_to_seo_metadata_table` before deploying
the API, then release Admin and Client. Keep the new database column during
an application rollback. Client v28 ignores saved robots in SSR and sitemap.
Pause edits in the SEO workspace while API v28 is active. Its save operation
can delete a row whose only override is robots. The migration rollback drops
saved robots overrides. Export those values first if they need to be recovered.

## v28.0 — public category pages

Date 2026-11-30. TASK-121 and TASK-102.

`GET /categories` lists all active categories, 25 per page, including the
saved `canonical_path` override. `GET /categories/{slug}` returns the active
category profile and managed SEO overrides. Existing `/catalog` responses
keep their shape. The Admin SEO category defaults use the dedicated path
`/category/{slug}` and the category's own name, description and public image.
Saved overrides retain their values.

Deploy the API before the storefront that reads the new operations and adds
category pages to the sitemap. On rollback, deploy the older storefront first.
There is no database migration. The API base stays `/api/v1`.

## v27.0 — catalog canonical paths

Date 2026-11-30. TASK-101.

### Breaking change

The closed responses for public product detail, brand detail, brand listing,
catalog items, active category SEO and Admin SEO include `canonical_path`.
Admin detail returns the automatic path in `defaults`. SEO overrides and
listings return a path or `null`. Strict v26 validators must be regenerated.
The API base stays `/api/v1`.

### Client migration

Admin `PUT /admin/seo-metadata/{type}/{id}` keeps its five required keys.
Omitting `canonical_path` preserves the stored value. Send `null` to reset it.
The storefront resolves the path against its configured public origin. Sitemap
consumers exclude listing entries whose canonical differs from their own path.

### Rollout and rollback

Apply `2026_11_30_000001_add_canonical_path_to_seo_metadata_table` before
deploying the API and then release Admin and Client. During application rollback,
retain the added database column. Rolling back the migration drops saved
canonical overrides. Export the values first if they need to be recovered.

## v26.0 — managed catalog SEO metadata

Date 2026-11-27. TASK-100.

### Breaking change

Product and brand detail responses contain `data.seo`. The previous schemas
were closed, so strict v25 readers reject the field. Fields inside `seo` can be
null. The catalog response adds `meta.active_category` to its open pagination
metadata. Admin SEO endpoints are additive. Endpoints use `/api/v1`.

Admin SEO list rows include the catalog image URL. Admin detail responses
include `defaults` for inherited text and the public Open Graph image.

### Client migration

Regenerate strict response validators against v26.0 before calling the updated
product and brand detail endpoints. Apply non-null SEO overrides per field and
keep computed metadata for empty values. The public response supplies the image
URL. Admin writes use the managed media ID.

### Rollout and rollback

Apply `2026_11_27_000001_create_seo_metadata_table` before serving the updated API.
Release the updated API, Admin and Client together. To roll back the application,
retain `seo_metadata` and its references so saved overrides can be recovered.
Rolling back the migration drops those overrides. Back up saved SEO before using
the migration rollback on a database with edits.

## v25.0 — product stock quantity range

Date: 2026-11-25.

### Breaking change

`POST /admin/products` and `PUT`/`PATCH /admin/products/{product}` now accept
only integers from 0 to 2147483647 inclusive for `stock_quantity`. PostgreSQL
stores the field as `integer`. Requests above the limit return `422` with
`error.details.stock_quantity`. Validate the same range in API clients before
rollout. The base URL stays `/api/v1`. Deployment and rollback require only
the corresponding application release.

## v24.0 — public collection pages

Date: 2026-11-24. Adds `GET /brands/{brand}/collections/{slug}` and the
paginated `GET /collections` for active collections of active brands. The
profile uses the product detail's stored collection and public image. Adds an
optional `collection_slug` catalog filter, paired with `brand` and mutually
exclusive with the legacy collection-name filter. This scopes results,
category navigation, price bounds and filter options to the collection. The
existing database and product publication rules are retained.

### Breaking change

Strict readers of `GET /products/{slug}` must accept `brand.page_available`
before backend rollout. The boolean reports whether the brand and its active
collections have public pages. Clients accepting older backend responses can
treat it as optional. The base path stays `/api/v1`. No database migration is
required. Deploy the API before enabling the collection page links and sitemap
entries. Roll back the Client routing and sitemap before removing the API.

## v23.1 — public brand pages

Date: 2026-11-17. Adds `GET /brands` (25 active brands per page, stable name/id
order) and `GET /brands/{slug}` with public brand profiles. Known active brands
are public independently of alphabet-menu publication or product presence;
unknown and inactive brands return 404. Existing brand name, description and
public image are used; private/nonimage media and administration metadata are
not exposed. No existing response schema changes, database migration or data
conversion is required. Deploy the API before enabling Client `/brand/<slug>`
links and sitemap entries. Roll back Client routing before removing the API.

### Breaking change

The combined unreleased v23.1 delivery also contains the v23.0 catalog
navigation projection described below. Relative to v22.0, strict consumers
must accept the added `category_navigation` response property before rollout.
The new brand endpoints themselves are additive; existing routes stay `/api/v1`.
No database migration is needed. Roll back application releases together.

## v23.0 — brand-scoped catalog category navigation

Date: 2026-11-17. `GET /catalog` always includes `category_navigation` with
`brand`, `total` and `categories` (each including `product_count`). Navigation
depends only on the selected brand, before category and additional refinements.
Counts include public products in the category subtree. Empty brands retain
their metadata; unknown brands produce null brand, zero total and no categories.
The global `categories` and `brand_navigation` projections remain unchanged.

### Breaking change

The previous PublicCatalogCollection schema rejected additional properties.
Strict response consumers must accept `category_navigation` before deployment.
Routes remain `/api/v1`; no database migration is required. Deploy backend and
Client together. During rollout Client accepts an absent navigation projection
and falls back to the previous category list without invented counts. Rollback
application releases together; no stored data or staff settings are converted.

## v22.0 — selected brands in catalog alphabet navigation

Date: 2026-11-17. Admin brand create/update requests accept the optional boolean
`show_in_catalog_menu`; it defaults to false, and omitting it on update preserves
the current setting. All Brand responses include the flag. Public `GET /catalog`
always includes `brand_navigation: [{id, name, slug}]`, selected only from active
opted-in brands, independent of category, filters, pagination or product presence.
Existing brand filters and product publication rules remain unchanged.

### Breaking change

Routes remain `/api/v1`. Previous Brand and PublicCatalogCollection schemas
rejected additional response properties. Strict consumers must accept the new
Brand property, including nested brands in admin product, relation and collection
responses, and the catalog `brand_navigation` array before backend deployment.
Deploy Admin and Client mappings together with the backend; Client treats an
absent navigation array from an older backend as empty during rollout.

Apply only the additive migration
`2026_11_17_000001_add_show_in_catalog_menu_to_brands` before serving the new
backend. Existing brands receive false and are never selected automatically;
staff opt them in through the existing catalog-management form and audit flow.
Rollback application code together first and retain the column to preserve staff
selections. Migration down removes only this new column and discards its choices;
it is unnecessary for an application rollback. No product data is converted.

## v21.0 — independent catalog filters and category navigation

Date: 2026-11-11. `GET /catalog` adds category `parent_id` and opt-in
`filters` metadata with `include_filters=1`. Optional subtree, price, stock,
sort and explicitly category-assigned characteristic filters are applied in SQL
before pagination. Existing exact category/brand/collection inputs and public
product projection remain available; no database migration is required.

### Breaking change

Routes remain `/api/v1`. Previous public catalog and category schemas rejected
additional response properties, so strict consumers must accept nullable
`categories[].parent_id` and optional `filters` before backend deployment.
Consumers omitting `include_filters` never receive `filters`; they still receive
category parent IDs. Deploy the updated Client with the backend to enable the
independent `/catalog` route; CMS publication and blocks no longer gate its
product listing. CMS title, illustration and SEO remain optional decoration.
Rollback application code together; saved CMS blocks and product data are
preserved, with no database conversion or restoration needed.

## v20.0 — editable page heading illustration

Date: 2026-11-10. Pages and saved content preview add nullable `intro`:
`{image_url: string|null, image_media_id: integer|null, image_alt: string}`.
Null selects the Client's page-specific default illustration. Omitted PATCH
fields preserve saved content; an object supplies all three keys. Public image
media IDs resolve to URLs in preview/published output. Drafts, snapshots and
URL-only references all protect files from explicit/automatic media deletion.

### Breaking change

Routes remain `/api/v1`. The previous Page, PublishedPage and ContentPreview
response schemas rejected extra properties, so strict consumers must accept
`intro` before backend deployment. Apply the additive nullable JSONB migration
`2026_11_10_000001_add_intro_to_pages` before serving backend code. Deploy Admin
and Client mappings together; no historical content is rewritten or republished.
Old snapshots project `intro: null` without being marked dirty solely for this
new default. Roll back application code first and retain the nullable column
and snapshots to preserve saved images. Dropping the column via migration down
discards draft selections and is not required for an application rollback.

## v19.0 — readable customer order numbers

Date: 2026-11-09. New order numbers use `customer_id-customer_order_sequence`,
e.g. `124-3`. Normalized phone determines the customer; registration is unchanged.
Legacy `AC-YYYYMMDD-XXXXXXXXXX` numbers remain valid, and admin responses also
document the existing `ANON-` plus 16 hexadecimal character retention format.

### Breaking change

Routes stay under `/api/v1`; response fields stay unchanged. Strict consumers
validating the former AC-only response pattern must accept the new positive
integer pair before backend deployment. The Admin and Client render the server
string without parsing it. Accept both new and historical formats; admin
Order/PaymentRegistration schemas also accept the existing ANON format.
AdminOrder.customer.name and delivery_address accept null, matching existing
retention output. Consumers must tolerate these anonymized contact values.
`customer_id` and `customer_order_sequence` are server-only and prohibited on checkout.
No new public lookup/history endpoint is introduced.

Apply `2026_11_09_000001_add_customer_order_numbers` before serving new checkout
code. The additive migration preserves all historical values; there is no history
backfill. Number suffixes count only orders created by the new numbering system.
Before rollback, stop new checkout writers and deploy code accepting both formats.
Keep the customers table, IDs and counters after the first number has been issued;
the migration deliberately refuses schema rollback after allocation, even after
retention has removed every phone. Dropping/restoring counters could reuse numbers.
Before any allocation, migration down/up is supported and preserves legacy rows.
Existing retention clears order linkage/sequence and clears customer phone when
its last linked order is destroyed, while retaining contact-free ID reservations.

## v18.0 — separate order progress from payment

Date: 2026-11-09. `GET /admin/order-statuses` retains the server catalogue for
historical names and queue filters, adding the required boolean `is_selectable`.
It is false for legacy `awaiting_payment` and `paid`, true for other active codes.
Admin hides non-selectable stages from the transition menu, retains historical
labels, and disables saving the legacy stage until another stage is chosen.
Payment options and data are independent and unchanged. No database migration.

### Breaking change

HTTP routes remain `/api/v1`. The previous OrderStatus response schema rejected
additional properties, so strict consumers must accept `is_selectable` before
deploying the backend. Filter transition options using this flag, retaining the
whole catalogue for labels and working-queue filters. PATCH order status now
returns 422 for `awaiting_payment` or `paid`, including a repeat of the current
legacy stage. Transitioning from either code into an allowed stage still works
and records history without changing payment. Existing orders and history are
not rewritten. Deploy Admin and backend together; rollback both code versions
if necessary. No data conversion or restoration is needed.

## v17.1 — active order queue counts

Date: 2026-11-05. Additive read-only `GET /admin/order-status-counts` requires
`orders.view` and returns `{data:{new:integer,working:integer,shipped:integer}}`
with nonnegative values and explicit zeroes. Counts cover the entire current
queue, independently of list search/payment/assignee/status filters, pagination
and statistics month. `new` and `shipped` count their direct codes; `working`
combines all active non-terminal catalog stages except those two, including
custom intermediate stages. Inactive/terminal stages are excluded from working.
Current persisted statuses are read without caching or personal data. No schema,
permission or existing response changes; no database migration required.

## v17.0 — responsible order manager

Date: 2026-11-05. Additive `GET /admin/order-assignees` and
`PATCH /admin/orders/{order}/assignee` require `orders.manage`. Candidates expose
only id/name for active employees with orders.manage. PATCH requires present
nullable integer assignee_id and returns 204, with server eligibility recheck,
transaction/order lock, and idempotent no-op. Audit order.assignee-changed metadata
contains previous/next IDs only. Public Order is unchanged.

### Breaking change

HTTP routes remain `/api/v1`. The previous AdminOrder schema disallowed additional
properties, so emitting the new fields breaks strict existing response validators.
Before: `{id, order_number, customer, ..., status, payment_status, ...}`.
After: `{id, order_number, customer, ..., status, assignee: {id, name} | null,
assigned_at: ISO8601 | null, payment_status, ...}`. Both new fields are required
in the admin list/detail response and are null for existing unassigned orders.
Update external strict AdminOrder validators and admin types to accept both fields
before deploying the backend and admin together. Assignment mutation itself returns
204; refresh the order snapshot to read the current identity and timestamp. Public
checkout callers need no response changes. No new permission is introduced.

### Data migration and rollback

List gains assignee_id/unassigned (query 1/0), combined with existing filters before
pagination. No permissions change. Migration
`2026_11_05_000001_add_assignment_to_orders.php` adds nullable FK with nullOnDelete,
assigned_at and assignee index, with no backfill. Employee deletion clears the FK
and preserves the order; explicit unassignment also clears assigned_at. Rollback
removes the new columns and assignment data; do not roll back the working database
without the owner's explicit instruction.

## v16.2 — compact order queues

Date: 2026-11-05. Additive `statuses[]` query parameter on `GET /admin/orders`:
1–100 distinct existing status codes, max 50 characters each, matched with OR
before pagination. It cannot be combined with non-empty `status`; malformed
values return the existing 422 envelope. Existing single-status/payment/search
filters remain compatible. Admin groups intermediate non-terminal stages into
«В работе» and keeps payment filtering separate. No data/schema migration.

## v16.1 — monthly order statistics

Date: 2026-11-05. Additive read-only `GET /admin/order-statistics?month=YYYY-MM`
requires `orders.view`. Returns total/new/completed/cancelled counts for the
selected Europe/Moscow creation month and previous calendar month, with rounded
percentage changes and null when growth has a zero baseline. Current statuses
determine the status counts; list filters and status-change dates do not affect
the cohort. No existing routes or schemas change; no database migration required.

## v16.0 — required checkout email

Date: 2026-11-05. HTTP routes remain `/api/v1`.

### Breaking change

POST /orders now requires a non-null, non-empty, valid `customer_email`
(string, RFC email, max 255). Missing, null, empty, whitespace-only and invalid
values return the existing 422 validation envelope before cart mutation.
This implements the owner's explicit request to require customer email.

Clients must collect email before advancing checkout and always send it as a
string. The Nuxt storefront and its OrderDetails type are updated together
with the backend. Update any external caller that previously omitted email.
Existing orders and anonymization keep nullable database storage; no data
backfill, deletion or migration is required. Request/response fields and routes
otherwise keep their current behavior. Both new-order mail deliveries are
scheduled after commit. Rollback requires reverting validation and storefront
together; existing rows need no conversion.

## v15.2 — order total range validation

Checkout returns the existing 422 validation envelope for totals beyond
PostgreSQL `numeric(20,2)`. Monetary fields retain their decimal string format.

## v15.1 — quantity available for a cart item

The cart item update response may include `error.details.available_quantity`
when a sellable product has less stock than requested. The optional detail
uses the existing validation error schema and carries one integer string.
Clients can fall back to the existing message if the detail is absent.

## v15.0 — three product-group characteristic roles

Date: 2026-11-02. HTTP routes remain `/api/v1`.

### Breaking change

Admin ProductGroup adds required `individual_attributes` (id/name/slug/type).
The previous closed response schema rejects the extra field. Create/update accept
optional `individual_attribute_ids` (0–20 assigned characteristics), disjoint from
axes. Omission preserves roles on update; an explicit empty list clears them.
Only characteristics outside both lists are shared and synchronized. Duplicate
axis tuples are accepted for distinct SKU/products. Public group members add
required `sku` for disambiguating identical visible axes and product names; update
strict public validators too. Only selected axes remain variant parameters.

### Client migration

Update strict Admin response validators and send the new array from role-aware
editors. Deploy Backend and Admin together to avoid an old editor presenting
individual fields as shared. New group XLSX exports append 20 individual columns;
old files without these columns preserve current roles on update, new blank
columns explicitly clear them. Product XLSX preflight uses the saved roles.

### Rollout and rollback

Apply the additive `2026_11_02_000001_create_product_group_individual_attributes`
migration before releasing Backend/Admin. Existing groups and product values are
unchanged. Verify PostgreSQL and import/export roundtrips before catalog writes.
After individual values diverge, rolling back only application code would resume
the old shared-value synchronization and can overwrite data. Stop catalog writes
and workers, retain a protected current-state backup, and either deploy a fix or
restore the verified pre-release application/database pair. The migration's down
method removes role assignments, so it is not a safe data-preserving rollback
after role edits. Do not automatically collapse distinct SKU with equal axes.

## v14.0 — public attribute groups

Date: 2026-11-02. HTTP routes remain `/api/v1`.

### Breaking change

Public product `attributes` adds required nullable `group`: `{id,name,sort_order}`.
The previous closed response schema rejects this additional property, so strict
response validators must update. Group data comes from the attribute's own group;
ungrouped attributes return null. Attribute value order, display formatting and
visibility remain unchanged. Empty and hidden-only groups are not published.
Product variation groups and their axis-value payloads keep their existing shape.

### Client migration

Update strict `PublicProductAttribute` response validators. Client specifications
may group rows by group ID, use its name as the section heading and sort sections
by group `sort_order` with a stable tie-breaker. Keep ungrouped rows visible and
support omitted group metadata while Backend and Client releases overlap.
No Admin input contract changes are required.

### Rollout and rollback

Release Backend and Client together, updating strict API consumers first. No
schema migration, data rewrite or publication is required. Roll back Backend and
Client together; old Client continues to display flat rows. A newer Client receiving
an older response displays those attributes without headings. Existing group
assignments remain stored and need no data restoration.

## v13.0 — brand-owned product collections

Date: 2026-10-30. HTTP routes remain `/api/v1`.

### Breaking change

Admin Product adds nullable `collection_id` and conditional `collection`; Category
adds `uses_collections`. Public product `collection` keeps `name`/`brand_slug` and
adds ID, slug, headline, description, brand country and public image URL/alt.
Previously closed response schemas reject these additions; regenerate strict
validators. `kollektsiya` becomes an archived attribute: public attributes omit it,
direct attribute writes reject it, completeness/category/group checks exclude it.
New assignments use `collection_id`, same brand and an enabled category. Occupied
collections and brands with collections cannot be deleted; these return 422.

### Client migration

Deploy Backend, Admin and Client together. Use `/admin/collections` with
`catalog.manage`. New workbooks use `collection_name`; the old
`attribute.kollektsiya` column resolves an existing collection scoped to brand.
Blank cells clear, missing columns preserve, conflicting aliases reject. Collection
names are not created implicitly by workbook import. Export/search/clone use the
new relation. Public name-scoped catalog URLs keep their existing shape.
The story block renders only with a public collection, nonempty description and
public image; a null collection produces no wrapper or spacing.

### Rollout and rollback

See `PRODUCT_COLLECTIONS_2026-10-30.md` for the guarded preflight/apply commands.
Run preflight on a protected PostgreSQL copy; resolve all blockers and explicitly
review enabled categories. Verify backup/restore, stop catalog writes/workers,
enter maintenance, migrate schema, run preflight/apply and verify full coverage
before reopening. An unresolved source/axis blocks cutover; never guess or erase
historical values. Original attributes remain unchanged. After new data is entered,
rolling back schema would lose new collection metadata: restore the verified
pre-cutover DB/application pair, retaining a protected new-state backup for
recovery. Do not claim schema rollback alone restores post-cutover edits.

Date: 2026-09-09.

Breaking compatibility policy: a breaking wire-contract change requires a new major
`info.version`. Its version section in this file must contain a `Breaking change` heading
and describe client migration, rollout and rollback. A patch/minor bump never authorizes
operation removal or another incompatible contract change.

## v12.0 — editable side-menu note

Date: 2026-10-28. HTTP routes remain `/api/v1`.

### Breaking change

Header responses now expose the required `menu_note` string (maximum 1000
characters). Previous closed response schemas reject the additional property;
strict consumers must update to v12.0. Both appearance and legacy home-page
PATCH accept `menu_note` optionally as string/null. Empty or null input stores
an empty string. Omitted input preserves an existing saved value. Missing
historical keys project the existing footer tagline without modifying storage;
an explicitly saved empty string disables the note instead of restoring it.

### Client migration

Admin edits the plain text in global header settings. Client renders the
side-menu note as text with line breaks, never as HTML, and uses the existing
site-settings phone/email and footer social links for the adjacent contact
section. These contact values are not duplicated in header storage. Update
strict home-page, appearance and saved-preview response validators. Saving
changes only the appearance draft; page publication retains appearance isolation.

### Rollout and rollback

Release backend, Admin and Client together. No schema migration, automatic
rewrite or content publication is required. Before rollback, retain a protected
copy of configured menu notes and the current appearance snapshots. Old Client
shows its former tagline; old backend rejects new `menu_note` writes. Roll back
all applications together and omit the property from writes to the old backend.
Do not discard saved JSON simply to satisfy older response validators. Restore
the compatible release and saved configuration to recover the editable note.

## v11.0 — independent footer navigation and social links

Date: 2026-10-28. HTTP routes remain `/api/v1`.

### Breaking change

Footer responses now always expose `navigation_links`, `social_links` and
`bottom_right_url`. Previous closed response schemas reject these new properties,
so strict consumers must update to v11.0. Both appearance and legacy home-page
PATCH accept the fields optionally. Flat link entries retain `{label,to}`;
navigation contains 0–256 entries and social links 0–12. Existing SafeSiteUrl,
255-character labels and 2048-character destinations apply. Empty lists hide
their columns. Empty/null URL input removes the bottom-right text link; output
uses an empty string. Unknown properties and nested groups remain rejected.

### Client migration

Admin manages the two lists independently and supplies a separate destination
for bottom-right text. Client renders safe configured links and hides empty
columns. Missing legacy navigation projects the flattened, deduplicated header
links in order; social links default to `[]` and the bottom-right URL to `''`.
Explicit navigation `[]` is preserved. Omitted optional fields from old writers
preserve already-saved values. Read projections never rewrite storage. Regenerate
strict response validators for all home-page/appearance and saved-preview APIs.
Saving remains draft-only and page publication cannot publish appearance edits.

### Rollout and rollback

Release backend, Admin and Client together before configuring these fields.
No schema migration, automatic content rewrite or publication is required.
Before rollback, retain a protected copy of new footer configuration. Old Client
renders its former header-derived navigation and ignores new display fields;
old backend rejects writes containing them. Roll back the three applications
together and ensure any older writer omits the new properties. Do not discard
stored JSON or snapshots merely to satisfy older response validators. Restore
the compatible release and saved configuration to recover new footer behavior.

## v10.0 — optional one-level navigation submenus

Date: 2026-10-28. HTTP routes remain `/api/v1`.

### Breaking change

Only `header.navigation` gains a union: existing `{label,to}` links remain valid,
and `{label,children:[{label,to}]}` defines a disclosure-only group without a
parent URL. The presence of `children` selects group mode. Previous strict
response schemas require `to` and forbid `children`, so consumers must update
to v10.0 before groups are used. All six homepage/appearance request and response
schemas use the same union; saved content preview uses the appearance schema.
Footer links remain flat `{label,to}` objects.

Navigation is an ordered list of 1–16 parents; groups contain 1–16 flat links.
Labels are nonempty strings up to 255 characters and destinations up to 2048.
Destinations retain SafeSiteUrl validation: internal paths starting with `/` or
HTTPS URLs, without credentials, whitespace, control characters or backslashes.
Mixed parent URLs/children, empty groups, extra nesting and unknown fields are
rejected with 422 by both `/admin/site-appearance` and legacy `/admin/home-page`.
The existing `/admin/pages` API continues to reject direct `site_layout` writes;
the global appearance workflow owns the JSON stored in the home page layout.

### Client migration

Admin edits only the active link/group shape. Client detects groups by `children`,
uses the parent as a disclosure button, and renders children as normal links.
Regenerate strict clients and response validators against v10.0. Old flat menus
continue to work without any data conversion; the older Client cannot render
new groups safely. Existing permissions, audit and explicit publication apply.
Saving updates only the appearance draft, including saved authenticated preview;
page publication does not publish the appearance draft.

### Rollout and rollback

Release compatible backend, Admin and Client together before saving or publishing
groups. No schema/data migration, automatic rewrite or publication is required.
Draft and published snapshots retain their existing content until explicitly
saved and published through the usual workflow. Before rolling back to a Client
that supports only flat links, explicitly restore and publish a compatible flat
menu through the updated editor, retaining a protected copy of the grouped
content. Then roll back all three application versions together. Do not silently
discard nested links or rewrite historical snapshots during rollback.

## v9.0 — independent menu banner destinations and notes

Date: 2026-10-27. HTTP routes remain `/api/v1`.

### Breaking change

Menu banner items (`materials.items` and `materials` page-block items) accept and
expose optional nullable `link_url` (maximum 2048 characters) and `note` (maximum
2000 characters). Previous closed response schemas reject these properties, so
strict clients must update to v9.0. Destinations use the same safe root-relative
path or HTTPS URL rules as grid banners. Missing/null links disable navigation;
empty request strings normalize to null. Item notes are independent, optional,
and never fall back to the section-level `materials.note`. The legacy section
note remains accepted as an optional nullable string, including empty input,
for compatibility; its stored value is retained by the migration. Its response
property is now optional and nullable, so consumers must also accept its absence
or null instead of requiring the former non-null shared note.

### Client migration

Admin edits each menu item's destination and note; the shared note editor is
removed. Client renders each item's note and makes its whole menu item clickable
when a safe destination exists, without a separate navigation badge. Neither
client should edit or render the legacy shared note. Grid data and link behavior
remain independent. Saving continues to change only the draft; publication
remains explicit.

### Rollout and rollback

After a protected backup and restore rehearsal following
[DATABASE_BACKUP_RESTORE.md](DATABASE_BACKUP_RESTORE.md), apply
`2026_10_27_130000_move_banner_menu_notes_to_items.php` after the existing menu-list
split migration and release compatible backend/Admin/Client together. This
additive, transactional, idempotent migration copies each menu section's own
legacy note only into items without a `note` key. Draft `pages.blocks`, published
`pages.published_snapshot.blocks`, and legacy `home_pages.content` are processed
separately. Explicit empty/null/custom item notes, links, all existing fields,
publication metadata and timestamps remain intact. No items or missing global
notes are invented; no content is published and clean/dirty state is preserved.
New defaults own their notes per menu item.

The migration deliberately refuses `down` because deleting independent notes
would discard edits. Application rollback may retain all additive fields, but
requires readers/writers that preserve them; strict old schemas are incompatible.
A data downgrade requires a verified protected pre-migration backup and
coordinated application rollback. Do not strip item notes/links automatically.

## v8.0 — optional destinations for grid banners

Date: 2026-10-27. HTTP routes remain `/api/v1`.

### Breaking change

Grid banner items (`categories.items` and `categories` page block items) accept
and expose an optional nullable `link_url` of at most 2048 characters. Adding a
response property breaks the previous closed item schemas even though existing
requests without the field remain valid. Destinations must be root-relative
internal paths or HTTPS URLs without credentials, whitespace, control characters
or backslashes. Empty request strings normalize to `null`; omitted/null values
leave a banner without navigation. The independent `materials` menu and its item
schema are unchanged and do not accept this field.

### Client migration

Admin must edit/save a destination per grid banner. Client must preserve that
value through its block mapping and navigate to that banner's configured URL.
Existing banners without a destination keep their current content and have no
navigation. Draft saves do not publish links; explicit publication retains each
banner's destination independently of menu items with the same ID.

### Rollout and rollback

Deploy compatible backend/Admin/Client together and refresh open editors. No
database migration, data backfill, default destination or automatic publication
is required. Existing draft and published JSON snapshots remain unchanged until
an editor saves/publishes them. A rollback must preserve stored destination
fields; older strict validators/response consumers cannot be assumed compatible.
Use coordinated application rollback with destination-aware readers/writers,
or restore a verified protected backup following
[DATABASE_BACKUP_RESTORE.md](DATABASE_BACKUP_RESTORE.md). Do not strip destinations
from content or merge grid and menu data automatically.

## v7.0 — independent homepage banner collections

Date: 2026-10-27. Admin labels are «Сетка баннеров» (`categories`) and
«Меню баннеров» (`materials`); HTTP routes remain `/api/v1`.

### Breaking change

The `materials` block/section now requires its own `items` array (0–12 entries)
in requests and responses, with the same item fields as `categories.items`.
An item ID must be unique within its own list; the two lists may reuse an ID.
Menu items, images and ordering no longer derive from the grid. `categories`
still requires at least one item. Existing editable headings are preserved.

### Client migration

Admin must edit/save `materials.items` separately. Client must map its image URLs
and render the menu from this list, including when the grid is absent/disabled.
An empty menu does not render a section. Remove grid-to-menu selection coupling;
menu tabs navigate only their own items. No request-time or render-time fallback
to `categories.items` is supported after migration.

### Rollout and rollback

Deploy compatible backend/Admin/Client together and refresh open editors.
Before the data migration, create and verify a protected backup using
[DATABASE_BACKUP_RESTORE.md](DATABASE_BACKUP_RESTORE.md). The additive migration
copies grid items once into an absent menu list, separately for each draft and
published snapshot; it never overwrites an existing list, including `[]`, and
does not publish draft changes. New menus start empty. When a legacy page has no
grid, its menu starts with an empty list. Media references for both snapshots
must remain protected.

Rollback must retain the additive field to avoid losing later independent menu
edits; old clients/validators cannot be assumed compatible with it. Use coordinated
application rollback or restore the verified backup in an isolated database,
then follow the project's restore procedure. Do not merge independent lists back
automatically or remove menu data in a down migration.

## v6.0 — single Russian phone contract

Date: 2026-10-20. Owner-approved unified telephone input, display and storage.
HTTP route URLs remain `/api/v1`; this version identifies the contract revision.

### Breaking change

Phone inputs now accept only a complete Russian number: canonical `+7` and ten
digits, the same formatted with separators, ten national digits, or legacy `8`
and ten digits. Foreign, incomplete, extension and ambiguous values return `422`.
Response phones and stored values are canonical `+7xxxxxxxxxx`. Site settings
retain the `phones` array key but allow at most one item; `[]` clears the phone.
Clients display `+7 (xxx) xxx-xx-xx` and use canonical values in `tel:` links.

### Client migration

Use the shared telephone primitive with automatic `+7` and ten national digits;
send canonical values. Replace multi-phone settings editors with one field.
If legacy settings contain multiple values, require an explicit choice and never
discard additional entries during an unrelated save. Existing legacy input
formats remain accepted when they identify a complete supported Russian number.

### Rollout and rollback

Deploy the backend and compatible Admin/Client together. No schema migration is
required. Run the default dry-run `phones:normalize` first; unambiguous historical
conversions require backup, verification on a copy and explicit `--apply`.
Invalid/multiple data stays unchanged for owner review. Details are in
[PHONE_NUMBER_NORMALIZATION.md](PHONE_NUMBER_NORMALIZATION.md).

Checkout keys created before normalization may have a different payload HMAC
for up to 24 hours; verify an existing order before retrying, and do not
automatically generate another key after `409`. On backup restore, replay old
retention tombstones before normalizing phones. Never rewrite tombstone HMACs.
Rollback backend and clients together; canonical numbers remain valid in the
previous contract. Restore a protected preconversion backup only if original
formatting is required; do not automatically expand a single-phone setting.

## v5.0 — page indexing controls

Date: 2026-10-20. Managed content pages support a separate `is_indexable` boolean.
New pages default to false; existing rows and old published snapshots retain true.
Saving the flag changes only the draft. Page publication activates the choice;
appearance publication does not change indexing.

### Breaking change

Page, published page, homepage and admin homepage responses add `is_indexable`.
Their previous closed schemas rejected unknown properties, so strict consumers
must update their response DTO/schema before rollout. Request payloads accept the
optional boolean on page creation/update; omission preserves the existing draft
choice on update. The `preview` slug is reserved for the protected Nuxt service
route and is rejected on creation/rename. `/api/v1` URLs and all existing fields remain available.

Deploy the additive database migration and backend before the Admin and Nuxt
clients. Existing clients may ignore the extra field. New clients interpret a
missing flag as true for old snapshots. Nuxt renders `noindex,follow` for excluded
pages and lists only published indexable content pages in `/sitemap.xml`.
Rollback clients first; retain the column and snapshots until the saved choices
are no longer needed. Dropping the column discards draft indexing choices and
requires a backup. Old code retains the content but may show unpublished changes
because its snapshot comparison does not recognize the added indexing property.

## v4.2 — authenticated saved-draft preview

Date: 2026-10-01. TASK-C005. Additive `GET /admin/content-preview/{slug}` returns
saved page content and global appearance drafts for the actual Nuxt renderer. The
response is `{data: {page: {title, slug, body, blocks, seo}, appearance: {header, footer}}}`.
Every request requires a current active Sanctum session and `content.manage`; no
reusable public link or token is issued. Enabled blocks, media and published shared
slider/banner dependencies use the same resolver as public page rendering.

Success and error responses are private/no-store/no-cache, noindex/nofollow, with
`Referrer-Policy: no-referrer`. Preview callers must send credentials and an allowed
Origin or origin-only Referer for Sanctum to initialize the session. Add the Nuxt
origin to `SANCTUM_STATEFUL_DOMAINS` and `CORS_ALLOWED_ORIGINS` when overriding them;
local defaults and `.env.example` include localhost/127.0.0.1 port 3000. Production
Admin, Nuxt and API must share the configured cookie site/domain.

No schema/data migration or public endpoint change is required. Deploy backend before
the preview UI. Rolling back the UI and endpoint leaves saved and published content intact.

## v4.1 — independent global appearance publication

Date: 2026-09-30. TASK-C004. Additive `/site-appearance` and `/admin/site-appearance`
GET/PATCH plus `/admin/site-appearance/publish` expose the global header/footer draft
and its separate publication. Existing homepage payloads retain their fields.

Homepage publication now retains the previously published global header/footer.
Legacy homepage header/footer updates still save the same appearance draft; callers
must publish it using the dedicated endpoint. Page `has_unpublished_changes` describes
page content and SEO only; the appearance endpoint has its own flag. Nuxt shell callers
should fetch `/site-appearance`, which remains available after home unpublication.

No migration is required: existing home `site_layout` and snapshot fields are retained.
Deploy backend/Admin/Client together to expose the independent publish action. Application
rollback may retain all schema/content, but restores the previous coupled publication
behavior; review outstanding appearance/page drafts before using that older editor.

## v4.0 — typed page drafts and explicit publication

Date: 2026-09-30. TASK-C002; the OpenAPI version is independent of `/api/v1`.

### Breaking change

Page responses add typed ordered blocks, SEO, publication timestamps and admin draft status.
Saving a page or homepage section no longer publishes it. `is_published:true` on create/update
is rejected; use the new explicit publish endpoint. `is_published:false` still withdraws a page.
Public page responses are independent published snapshots, including the published slug;
strict old response validators must be regenerated. System page slugs cannot be renamed/deleted.
`/home-page` adds blocks while retaining existing section fields; the shared header/footer
also remain unpublished until the saved home draft is explicitly published.

### Client migration

Regenerate validators against v4.0. Read the draft through admin endpoints; save it, then call
`POST /admin/pages/{page}/publish` or `POST /admin/home-page/publish`. Use
`has_unpublished_changes`, `is_published`, and `published_at` for editor states. Render public
blocks in array order and ignore disabled blocks. Hero slides and image URLs are resolved by
the public API. Nuxt, Admin, and Laravel in this repository migrate together.

### Rollout and rollback

Apply `2026_09_30_120000_add_page_content_snapshots` before serving new code. It adds columns
and media FK references, preserves prior page text and homepage content, seeds missing system
pages and appends missing public navigation links without replacing existing entries. A colliding
generic `home` retains its legacy body in the draft; only previously published text is exposed.
Existing public data is initially snapshotted; later draft saves do not alter it.

The migration deliberately refuses `down`: dropping snapshots would destroy the independent
draft/published versions. Application rollback may keep the additive schema. A full schema
downgrade requires restoring a verified pre-migration backup and coordinating old application
versions; do not run destructive rollback on current content. Resources and stored media remain.

## v3.0 — managed homepage and banner presentation

Date: 2026-09-29. The OpenAPI document version remains independent of the `/api/v1` URL prefix.

### Breaking change

Banner responses now include `eyebrow` and `image_alt`. Their `image_url` can be a root-relative
storefront asset path as well as an absolute URL. The v2.0 banner response schemas prohibited
additional properties and required an absolute URI, so strict response validators can reject
these responses. The new homepage endpoints are additive.

### Client migration

Regenerate strict clients and response validators against v3.0 before using the updated banner
endpoints. Accept the two new nullable presentation fields. Resolve root-relative banner image
paths against the public storefront origin; continue to accept existing absolute image URLs.
The Admin editor and Nuxt storefront in this repository have been updated together.

### Rollout and rollback

Apply the homepage migration, then deploy the backend and updated Admin/Client together. Any
external client with a strict v2.0 banner response validator must move to v3.0 before calling
the updated backend. For rollback, restore the previous application versions together and retain
the added columns, homepage table, and seeded content until a separate data-preserving cleanup;
dropping the new schema would discard administrator edits.

## v2.0 — managed media response fields

Date: 2026-09-27. The OpenAPI document version is independent of the `/api/v1` URL prefix.

### Breaking change

Category, brand and banner responses include managed media references and metadata. These
fields also appear in nested category and brand objects in product responses. The previous
response schemas prohibited additional properties, so strict schema validators can reject
the expanded responses even though existing fields retain their meaning.

### Client migration

Update generated clients and strict response validators to the v2.0 OpenAPI document before
deploying the media library. Clients should accept the new media fields and continue reading
existing identifiers and URLs. Banner `image_url` still resolves to the effective image URL;
`legacy_image_url` preserves the external URL separately for editors.

### Rollout and rollback

Deploy the media migration before the backend that reads the new tables, then release clients
using the v2.0 schema. Keep old clients that reject unknown response fields off the new backend
until updated. For rollback, restore the prior backend and client versions together; retain the
media tables and stored files until a separate data-preserving rollback plan is approved.

## v1.2 — guest cart token storage and expiry

Date: 2026-09-15. The HTTP contract is unchanged: clients continue using the 64-character
`X-Cart-Token`. The specification now documents that only its HMAC is persisted and that unknown or
expired carts return `404`. Empty, abandoned and checked-out TTLs are server configuration. After a
successful checkout the token remains usable for an immediate idempotent replay, but cannot accept
new items; clients start a new cart by calling `GET /cart` without the old header. Deploy the schema
migration before serving the new code. Rollback requires a pre-migration database restore because
the raw legacy tokens are intentionally not recoverable from their HMACs.

## v1.1 — checkout idempotency

## Breaking change

`POST /api/v1/orders` now requires a client-generated `Idempotency-Key` HTTP header (16–255
characters). A request missing the header receives the standard `422 validation_failed` response.

## Client migration

Before releasing the backend, every checkout client must generate one cryptographically random key
for an order submission and keep it while retrying that same submission. A newly started checkout
must use a new key. The current repository contains no implemented client checkout caller.

## Rollout and rollback

Deploy the migration and backend together, then release checkout clients that send the header. The
database record stores only HMAC values and an order reference; `checkout-idempotency:prune` deletes
it after 24 hours. If rollback is necessary during the migration window, restore the prior API
release before accepting checkout requests from legacy clients; do not persist raw keys or customer
payloads as a compatibility workaround.
