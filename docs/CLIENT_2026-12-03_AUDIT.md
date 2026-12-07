# Аудит витрины AgatCeramic от 2026-12-03

> **Статус.** Исторический отчёт. Действующие возможности и обязательные проверки
> описаны в [CURRENT_STATE.md](CURRENT_STATE.md) и [CI.md](CI.md).

## Область и итог

- **Ревизия.** `fe45c04` и изменения аудита в рабочей копии.
- **Область.** `frontend/client`, публичные Laravel API витрины, запросы каталога,
  карточки товара, общих настроек и корзины, HTTP-контракт и публикация контента.
- **Среда.** Windows, Node 24.19.0, Chromium с синтетическим API, PHP 8.3.1 и
  SQLite `:memory:`, а также изолированный Docker с PHP 8.3.35 и PostgreSQL 17.9.
  Планы запросов на рабочих объёмах, пиковые подключения и заголовки
  production-прокси требуют проверки отдельно.

В целом архитектура витрины соответствует правилам проекта. Страницы Nuxt формируют
SSR и SEO, предметные компоненты и composables ведут сценарии, сервисы вызывают
Laravel API. Главная зона для упрощения — каталог, где правила загрузки, отображения и SEO
распределены между несколькими крупными точками. Состояние готовности к production
зависит от проверки общего лимита API, sitemap и оставшегося предупреждения зависимостей.

## Архитектура и документация

| Правило | Оценка | Что установлено |
| --- | --- | --- |
| SOLID и ответственность слоёв | В целом соблюдается | Route-компоненты товара и категории задают URL и SSR. `CatalogPageBody` совмещает навигацию, фильтры, отчёт об ошибках и SEO. Общие типы товара и каталога объявлены в `types/contentPage.ts`, откуда их берут корзина, карточки и форматирование единиц. Границы стоит уточнять при следующем изменении этих сценариев. [Карточка товара](../frontend/client/app/pages/products/%5Bslug%5D.vue), [каталог](../frontend/client/app/features/catalog/components/CatalogPageBody.vue), [типы](../frontend/client/app/types/contentPage.ts). |
| DRY, KISS и читаемость | В целом соблюдается | Карточки каталога и рекомендаций используют общие `ProductCard` и `ProductCardList`. Корзина и карточка используют единый `UiQuantityInput`, формы используют `UiTextField`. В каталоге стоило устранить дублирование запросов, а в sitemap — выделить чтение страниц, сбор URL и формирование XML. [Карточки](../frontend/client/app/features/product/components/ProductCardList.vue), [поле количества](../frontend/client/app/components/ui/UiQuantityInput.vue), [sitemap](../frontend/client/server/routes/sitemap.xml.get.ts). |
| REST и CRUD | Есть историческое исключение | Каталог и CMS читаются через `GET`. Корзина изменяет позиции через `POST`, `PATCH` и `DELETE`, заказ создаётся `POST` с ключом идемпотентности. `GET /cart` без токена создаёт запись, что нарушает семантику чтения. Переход на отдельное создание уже запланирован. [Контракт корзины](API.md#корзина), [TASK-A102](../tasks/IN_PROGRESS.md#task-a102--чтение-и-создание-гостевой-корзины). |
| Ошибки, SSR и SEO | Частично соблюдается | `useAsyncData` переносит начальный результат в SSR payload. Некорректный фильтр с ошибкой `422` получает HTTP `503` на странице каталога. Параметр `in_stock=0` показывает активный фильтр в интерфейсе, хотя сервер отдаёт нефильтрованный список. На странице товара запрос не получает сигнал отмены от `useAsyncData`. [Сценарий каталога](../frontend/client/app/features/catalog/composables/useCatalog.ts), [активные фильтры](../frontend/client/app/features/catalog/composables/useCatalogAppliedFilters.ts), [сервис товара](../frontend/client/app/features/product/services/products.ts). |
| Документация и проверки | Основные источники на месте | README отставал от реализованного восстановления корзины и checkout. Модульные тесты вариантов товара были за пределами Playwright и CI. Исправлены сведения и добавлен запуск тестов. OpenAPI описывает `active_category` в `PublicCatalogCollection.meta`, но оставляет неописанными поля пагинации, используемые витриной. [README](../frontend/client/README.md), [OpenAPI](openapi.json), [CI](CI.md#client). |

Места с расхождениями в основном сосредоточены в каталоге. При следующей правке
каталога стоит отделить его SEO от интерфейса фильтров и закрепить общий формат
пагинации, чтобы обработка `422`, сортировки и догрузки проверялась по одному контракту.
[Задачи витрины](../tasks/TODO.md#поддерживаемость-и-производительность-витрины).

## Запросы к API и базе данных

Nuxt обращается к Laravel по HTTP. Соединения с PostgreSQL открывает Laravel.
Существующие тесты фиксируют ноль дополнительных SQL-запросов при сериализации
предзагруженных карточек и деталей товара. Число запросов за вариантами характеристик
в тесте не растёт при переходе от одной характеристики к десяти. Поиск в шапке
фильтрует пункты меню в браузере, поэтому ввод текста не создаёт SQL-запросов.
[Карточки](../backend/tests/Feature/Api/PublicCatalogCardTest.php),
[детали товара](../backend/tests/Feature/Api/PublicProductTest.php),
[варианты характеристик](../backend/tests/Feature/Api/PublicCatalogFilterTest.php),
[поиск в шапке](../frontend/client/app/components/shared/SiteHeader.vue).

| Приоритет | Наблюдение и результат |
| --- | --- |
| Исправлено | Догрузка запрашивает товары и пагинацию без `include_filters`. На PostgreSQL 17.9 и SQLite журнал Laravel показал 20 SQL-операций с флагом и 14 без него на каждой из двух страниц. В тесте 26 синтетических товаров, одна активная категория, один бренд, одна фильтруемая характеристика и включённые потомки. Состав страниц из 24 и 2 товаров совпал. Замер отражает число операций для указанного каталога. [Клиентский сценарий](../frontend/client/app/features/catalog/composables/useCatalogLoadMore.ts), [условие backend](../backend/app/Http/Controllers/Api/V1/CatalogController.php). |
| Исправлено | Выбор бренда на широком экране отправлял два одинаковых HTTP-запроса, один из которых успевал дойти до API до отмены. Применённый запрос теперь даёт и товары, и варианты фильтров. Мобильная панель по-прежнему получает варианты для черновика до нажатия «Применить». [Сценарий фильтров](../frontend/client/app/features/catalog/composables/useCatalogDraftFilters.ts), [браузерный тест](../frontend/client/e2e/catalog-brand-scope.spec.ts). |
| Высокий | Одновременные запросы sitemap в одном процессе Nitro делят один обход. Каждый новый обход по-прежнему последовательно перечитывает пять публичных списков. Каталог выдаёт по 24 товара на страницу и строит данные карточек и навигацию. В текущем Compose Nitro обращается к Laravel с внутреннего адреса. При учёте запросов по IP обход 1 345 товаров вместе с одной страницей каждого из четырёх остальных списков требует 61 вызов. Это превышает общий лимит в 60 в минуту, если запросы попадают в одно окно. В том же окне обычные SSR-запросы могут получить `429`, а sitemap вернёт `503`. [Маршрут sitemap](../frontend/client/server/routes/sitemap.xml.get.ts), [каталог](../backend/app/Queries/PublicCatalogQuery.php), [лимит API](../backend/app/Providers/AppServiceProvider.php), [Compose](../compose.yaml). |
| Средний | Мобильный запрос вариантов фильтров получает до 24 товарных карточек, хотя для черновика нужны только варианты и навигация. Сортировка, `COUNT`, глубокий `OFFSET` и подсчёт навигации требуют `EXPLAIN (ANALYZE, BUFFERS)` на репрезентативной тестовой PostgreSQL перед выбором индексов. [Запрос каталога](../backend/app/Queries/PublicCatalogQuery.php), [запрос навигации](../backend/app/Queries/PublicCatalogNavigationQuery.php). |

## Безопасность

Предпросмотр использует Sanctum, проверку активного сотрудника и `content.manage`.
Черновик читается в браузере, а после потери доступа или скрытия очищается.
Ссылки из CMS проверяются, JSON-LD экранирует `<`. Оформление заказа повторно проверяет
цену и остаток на стороне Laravel, а транзакция и идемпотентность защищают повторную отправку.
[Маршруты Laravel](../backend/routes/api/v1/admin.php),
[предпросмотр](../frontend/client/app/features/preview/composables/useDraftPreview.ts),
[URL](../frontend/client/app/utils/siteUrls.ts),
[Schema.org](../frontend/client/app/utils/structuredData.ts),
[создание заказа](../backend/app/Services/OrderCreationService.php).

| Приоритет | Результат |
| --- | --- |
| Исправлено | Успешные `GET /cart` и `POST /orders` теперь возвращают `Cache-Control: private, no-store`, в том числе повтор заказа. Витрина использует `cache: 'no-store'` для запросов корзины и заказа. JSON и маршруты соответствуют прежнему контракту. [OpenAPI v30.1](OPENAPI_MIGRATION_PLAN.md#v301--guest-cart-and-checkout-cache-control). |
| Высокий, зависимости | Совместимые обновления `cross-spawn` до 7.1.2, `ws` до 8.23.1, `terser` до 5.51.4, `node-forge` до 1.4.4 и `tar` до 7.5.24 уменьшают результат `npm audit --omit=dev` с пяти затронутых пакетов до одного high. Полный `npm audit` даёт тот же результат. Оставшийся `tar` входит в цепочку сборки `nitropack → @vercel/nft → @mapbox/node-pre-gyp` и отсутствует в проверенном SSR-артефакте. `tar` 8 ломает используемую родительским пакетом потоковую распаковку. Проверка зависимостей CI остаётся блокирующей. [Lock-файл](../frontend/client/package-lock.json), [объявление tar](https://github.com/advisories/GHSA-7c32-79xj-j3jp), [исходник node-pre-gyp](https://github.com/mapbox/node-pre-gyp/blob/v2.0.3/lib/install.js). |
| Средний, поведение браузера | Гостевой bearer-токен доступен скрипту на origin магазина через `localStorage`. Это документированный способ восстановления корзины. При внедрении защиты на прокси проверить CSP и `frame-ancestors` с разрешённым Admin iframe, HTTPS и настройку канонического HTTPS origin. [Хранение токена](../frontend/client/app/features/cart/composables/useCart.ts), [Nuxt](../frontend/client/nuxt.config.ts), [TASK-144](../tasks/TODO.md#task-144--security-hardening). |
| Требует решения ответственного за ПДн | Чекбокс согласия проверяется в браузере. Текущий API заказа не получает факт согласия или идентификатор версии документов. Требование к подтверждению согласия согласуется в рамках допуска к запуску. [Форма](../frontend/client/app/features/checkout/components/CheckoutConsent.vue), [валидация API](../backend/app/Http/Requests/Api/V1/StoreOrderRequest.php), [TASK-145](../tasks/TODO.md#task-145--production-deployment). |

## Проверки

- SQLite. Целевой набор PHPUnit охватил 170 сценариев, из них 3 пропуска и 1 231 проверка.
  До исправления три сценария создания, чтения корзины и повтора заказа выявили отсутствие `no-store`.
- PostgreSQL 17.9. Миграции с нуля, 170 целевых тестов PHPUnit и 1 254 проверки.
- Backend. Laravel Pint проверил изменённые PHP-файлы, PHPStan — оба контроллера.
- Client. Чистая установка зависимостей, 7 модульных тестов, Prettier, Nuxt typecheck и SSR build.
- Playwright. Полный production SSR-набор из 286 сценариев прошёл в Chromium с синтетическим
  API на изолированных портах. В проверку входят каталог, корзина, checkout, preview и sitemap.
  Проверка одного обхода sitemap для одновременных запросов прошла восемь повторов.
- Режим разработки. Оба сценария preview и Nuxt DevTools прошли в отдельном прогоне Chromium.
- Независимый UI Design Guard. 16 проверок Chromium. Каталог и страница бренда не переполняются
  на 320, 640, 768, 1024 и 1280 px. Проверены сохранение и возврат фокуса, догрузка,
  мобильное применение и отмена фильтров, ошибка и повтор, SSR и hydration. Axe не нашёл
  нарушений в мобильной панели и проверенных desktop-областях фильтров.
- Контракт и документация. Redocly, проектные правила OpenAPI, 5 тестов инструментария,
  совместимость с v30.0 и проверка ссылок Markdown.
- Прикладные изменения не требуют новых миграций. Рабочие данные не использовались в тестах.

## Изменённые файлы

- Каталог. [Компонент страницы](../frontend/client/app/features/catalog/components/CatalogPageBody.vue),
  [состояние каталога](../frontend/client/app/features/catalog/composables/useCatalog.ts),
  [черновик фильтров](../frontend/client/app/features/catalog/composables/useCatalogDraftFilters.ts),
  [догрузка](../frontend/client/app/features/catalog/composables/useCatalogLoadMore.ts),
  [сервис каталога](../frontend/client/app/features/catalog/services/catalog.ts).
- Остальные модули витрины. [Sitemap](../frontend/client/server/routes/sitemap.xml.get.ts),
  [сервис корзины](../frontend/client/app/features/cart/services/cart.ts),
  [сервис заказа](../frontend/client/app/features/checkout/services/orders.ts).
- Браузерные проверки. [Фильтр бренда](../frontend/client/e2e/catalog-brand-scope.spec.ts),
  [догрузка](../frontend/client/e2e/catalog-load-more.spec.ts),
  [sitemap и SSR](../frontend/client/e2e/ssr-performance.spec.ts).
- Laravel. [Контроллер корзины](../backend/app/Http/Controllers/Api/V1/CartController.php),
  [контроллер заказа](../backend/app/Http/Controllers/Api/V1/OrderController.php),
  [тесты корзины](../backend/tests/Feature/Api/GuestCartTest.php),
  [тесты заказов](../backend/tests/Feature/Api/OrderCreationTest.php).
- Зависимости и запуск проверок. [package.json](../frontend/client/package.json),
  [lock-файл](../frontend/client/package-lock.json), [workflow CI](../.github/workflows/ci.yml).
- Документация. [README](../frontend/client/README.md), [API](API.md), [OpenAPI](openapi.json),
  [история версий](OPENAPI_MIGRATION_PLAN.md), [CI](CI.md), этот отчёт,
  [DONE](../tasks/DONE.md#аудит-витрины-и-точечный-рефакторинг) и [TODO](../tasks/TODO.md#поддерживаемость-и-производительность-витрины).
