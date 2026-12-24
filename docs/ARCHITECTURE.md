# Архитектура AgatCeramic

## 1. Приложения и границы

```text
Vue Admin SPA ─┐
Nuxt Client ───┴→ Laravel API ─┬→ PostgreSQL
                               ├→ Redis (кэш и очередь)
                               └→ Файловое хранилище
```

Laravel — API-only модульный монолит. Он владеет данными и бизнес-правилами
доступа, каталога, корзины, заказов, обращений, контента, настроек и аудита.
Nuxt отвечает за SSR витрины, Vue Admin — за интерфейс сотрудников. Worker и
scheduler запускают вынесенные из HTTP фоновые сценарии того же приложения.
Топология локального запуска описана в [OPERATIONS.md](OPERATIONS.md).

[DOCUMENTATION.md](DOCUMENTATION.md) определяет источники по темам. Общие
требования к изменениям закреплены в [корневом AGENTS.md](../AGENTS.md),
правила слоёв и каталогов — в AGENTS.md соответствующего приложения.

### Проверка архитектуры изменений

При каждой доработке проследить затронутый сценарий от точки входа до наблюдаемого
результата, включая отказ и восстановление. Сверить направление зависимостей между
слоями, владельца каждого правила и доступные реализации. Новую зависимость или общий
модуль вводить для конкретной задачи. Сохранять независимые UI-kit Admin и Client.

[Регламент проверки качества кода](CODE_QUALITY_REVIEW.md) определяет пороги разбора,
критерии независимого ревью и порядок устранения замечаний. Code Quality Guard
проверяет в том числе поведение, которое статический анализ не устанавливает.
Для изменений интерфейса дополнительно действует [UI Design Guard](UI_DESIGN_REVIEW.md).

## 2. Backend

[Backend AGENTS.md](../backend/AGENTS.md) определяет правила разработки. Запись
проходит через Route, Form Request для нетривиальной валидации, Controller и
application service. Сервис владеет инвариантами и транзакцией. При чтении
Controller использует Query object для сложной выборки или Model для простого
чтения и возвращает API Resource. Ресурс формирует ответ из подготовленных
данных. Eloquent Model отвечает за связи, casts, scopes и локальное поведение.
Отдельный repository нужен, когда сценарий требует собственной границы доступа
к данным.

- [app/Http](../backend/app/Http) — входная валидация, авторизация, вызов
  сценария и представление ответа.
- [app/Services](../backend/app/Services) — прикладные сценарии, транзакции и
  координация интеграций.
- [app/Queries](../backend/app/Queries) и [app/Models](../backend/app/Models) —
  выборки, persistence и локальное поведение сущностей.
- [app/Jobs](../backend/app/Jobs) и [app/Console](../backend/app/Console) —
  входы для фоновых и эксплуатационных сценариев. В очередь, которой нужны
  зафиксированные данные, задания передаются после commit.

### Состав групп вариантов

Состав группы вариантов проверяет
[`ProductGroupCompositionValidator`](../backend/app/Services/ProductGroupCompositionValidator.php):
он блокирует товары и оси, проверяет совместимость товаров, роли характеристик,
наличие значений осей и равенство общих значений. Транзакцией, записью связей и аудитом
владеет [`ProductGroupManagementService`](../backend/app/Services/ProductGroupManagementService.php).
Эти правила общие для ручного редактирования, предварительной проверки и исполнения
Excel-импорта, а также повторной проверки после изменения характеристик товара.
Предварительная проверка книги откатывает пробное применение; исполнение заново
проверяет актуальное состояние внутри атомарной операции. Разбор строк Excel
остаётся в workbook reader/planner и не дублирует проверки состояния каталога.

### Автоматические границы

`composer architecture` из `backend/` разбирает `app/**/*.php` через PHP Parser.
Блокирующий шаг [CI](CI.md) реализован в
[ArchitectureGuard.php](../backend/scripts/architecture/ArchitectureGuard.php).

| Код | Что блокирует guard |
| --- | --- |
| `Http/Controllers` | DB facade, распознаваемые прямые Eloquent mutations, `app()`, `resolve()`, глобальные `request()` и `auth()`. |
| `Services` | Зависимости от `App\Http\*` и HTTP-типов Request, Resource и Response, перечисленных в guard. |
| `Models` | Зависимости от HTTP, Services, Queries, Jobs, Console и Mail. |
| `Queries` | Зависимости от HTTP, Services, Jobs, Console и Mail. |
| `Http/Resources`, `Http/Responses` | Зависимости от Services, Queries, Jobs, Console и Mail. |
| `Jobs`, `Console`, `Mail`, `Logging` | Зависимости от Controllers, Requests, Resources и Responses. |

ArchitectureGuard отдельно сообщает о превышениях длины PHP-классов, методов
и сложности методов. [Таблица порогов](CODE_QUALITY_REVIEW.md#пороги-для-разбора)
различает автоматические сигналы и ручные проверки. Блокирующие нарушения границ
слоёв проверяются независимо от размера кода. Временное исключение в
[architecture-allowlist.php](../backend/scripts/architecture-allowlist.php)
указывает точные `path`, `rule`, `line`, причину и задачу удаления долга.
Некорректная или устаревшая запись блокирует проверку.

### API

Laravel регистрирует публичные и административные маршруты в
[реестре API v1](../backend/routes/api/v1.php). Admin использует cookie/session
аутентификацию Sanctum с CSRF. Backend проверяет доступ независимо от
маршрутизации Admin. Гостевая корзина использует отдельный токен.
Форматы запросов, ответов и ошибок задаёт [OpenAPI](openapi.json).
Сценарии интеграции описаны в [API.md](API.md).

### Границы предметных сценариев

- [ProductManagementService](../backend/app/Services/ProductManagementService.php) владеет
  атомарными созданием, обновлением и удалением товара. Предметные проверки уже вынесены
  в специализированные зависимости; сервис задаёт их порядок и границу транзакции.

  | Зависимость | Создание | Обновление | Удаление |
  | --- | --- | --- | --- |
  | `AuditLogService` | Событие создания | Снимок и изменения | События товара и группы |
  | `CatalogAttributeIntegrityService` | — | Совместимость с новой категорией | — |
  | `StorageCleanupService` | — | — | Задачи очистки изображений |
  | `ProductCompletenessService` | Проверка активации | Проверка явной активации | — |
  | `CatalogSkuService` | Выдача SKU | — | — |
  | `ProductCollectionAssignmentValidator` | Проверка коллекции | Проверка коллекции | — |
  | `SeoRedirectHistory` | — | История публичного slug | — |

  При создании блокируется категория, затем назначенная коллекция. Если префикс SKU
  отсутствует, `CatalogSkuService` дополнительно блокирует корневую категорию
  и при необходимости счётчик префиксов; затем блокируется счётчик номеров SKU.
  При обновлении блокируются исходная и целевая категории по возрастанию ID, затем
  перечитывается и блокируется товар; конкурентная смена его категории на категорию
  вне заблокированного набора отклоняется. После ограничений группы проверяются
  новая категория и коллекция.
  Запись предшествует проверке явной активации, истории slug и аудиту; любой отказ
  откатывает всю операцию. При удалении блокируются товар, затем его группа.
  Группа из двух участников расформировывается со снимком исходного состава;
  для большей группы аудит фиксирует состав до и после удаления. Задачи очистки
  изображений сохраняются до удаления товара; их отправка выполняется после commit
  через `StorageCleanupService`, откат отменяет задачи и callbacks.

  `ProductController` использует все три сценария, импорт цен и статусов и перенос
  исторических коллекций — обновление. `ProductImportExecutor` вызывает создание
  и обновление с `deferAudit: true`, сохраняя проверку коллекции, полноты, SKU и историю
  slug; итоговый аудит строки записывает после характеристик и повторной активации.
  Внешней транзакцией строки и checkpoint владеет вызывающий импорт.

  По результату TASK-A153 сервис сохранён целиком: три CRUD-метода координируют одну
  сущность, а проверки и файловая инфраструктура уже отделены. Выделение удаления
  за прежним фасадом лишь заменило бы одну зависимость другой; прямой перевод
  потребителей добавил бы самостоятельную точку входа без упрощения транзакций.
  `update` превышает пороги длины и сложности: последовательность блокировок,
  проверок и записи оставлена явной в одном атомарном сценарии. Разделение на
  дополнительные классы ради числа зависимостей или метрики не требуется.
- `PublicCatalogRequest` проверяет цену и JSON-предикаты характеристик отдельными
  методами: структуру, доступность в категории, значения и порядок границ.
  [PublicCatalogAttributeFilter](../backend/app/Data/PublicCatalogAttributeFilter.php)
  передаёт проверенные критерии и загруженную характеристику в `PublicCatalogQuery::products`.
  Query применяет предикаты без повторного JSON-разбора и зависимости от HTTP;
  загруженные определения переиспользуются при формировании метаданных фильтров.
- [PublicCatalogPageQuery](../backend/app/Queries/PublicCatalogPageQuery.php) подготавливает
  страницу каталога: активную категорию с SEO, категории с изображениями, бренды,
  навигацию, необязательные фильтры и пагинацию товаров с загруженными связями.
  `page` и `filterOptions` используют общую подготовку контекста навигации и фильтров;
  проверенные определения характеристик из Request переиспользуются без повторного чтения.
  [PublicCatalogPage](../backend/app/Data/PublicCatalogPage.php) и
  [PublicCatalogContext](../backend/app/Data/PublicCatalogContext.php) передают данные без
  HTTP-зависимостей. [PublicCatalogCollection](../backend/app/Http/Resources/PublicCatalogCollection.php)
  формирует метаданные страницы поверх стандартной пагинации Laravel, а
  [PublicCatalogContextResource](../backend/app/Http/Resources/PublicCatalogContextResource.php)
  представляет общий контекст. Сериализация страницы и вариантов фильтров не выполняет SQL.
- Каталог хранит самостоятельные продаваемые позиции. Группы связывают
  позиции для навигации по вариантам, а коллекции принадлежат брендам.
  Инварианты и модель связей описаны в [DATABASE.md](DATABASE.md).
- Checkout повторно проверяет актуальные цены и остатки. Транзакция создаёт
  заказ, снимки позиций и записи почтовых доставок. После commit очередь
  получает ID доставок. [Публичный checkout](API.md#заказы),
  [учёт оплаты в Admin](API.md#заказы-1).
- Сервисы импорта разделяют чтение файла, проверку, планирование, запись и
  генерацию отчёта. Оркестрация владеет транзакциями и checkpoint, а фоновые
  задания — обработкой пакетов и очисткой временных файлов. Подробности
  импорта и очистки медиатеки находятся в [QUEUE.md](QUEUE.md).
- Общий импорт товаров читает XLSX через
  [ProductWorkbookReader](../backend/app/Services/ProductWorkbookReader.php): он обходит
  листы, связывает SEO товаров по SKU и закрывает книгу и активный XML-поток в одном
  `finally` через `XlsxReaderCleanup`. [ProductWorkbookSheetReader](../backend/app/Services/ProductWorkbookSheetReader.php)
  проверяет структуру строк и лимиты; [ProductWorkbookHeaderParser](../backend/app/Services/ProductWorkbookHeaderParser.php)
  разбирает технические и русские заголовки, используя SEO характеристик или справочник.
  `ProductImportRowMapper::localize` преобразует значения строки и разрешает ссылки
  на товары, категории и бренды. Чтение книги не планирует и не записывает товары.
- Импорт групп читает книгу через
  [ProductGroupWorkbookReader](../backend/app/Services/ProductGroupWorkbookReader.php): он проверяет
  наличие обязательных листов и строк групп и закрывает книгу и активный XML-поток
  через `XlsxReaderCleanup`. [ProductGroupWorkbookSheetReader](../backend/app/Services/ProductGroupWorkbookSheetReader.php)
  распознаёт старые и текущие заголовки, читает «Группы» и «Состав», проверяет физические
  номера строк и лимиты, исключает скрытые справочники и формирует ошибки неполного состава.
  Отсутствие индивидуальных колонок отличается от пустого списка ролей. Планирование
  изменений и запись остаются у `ProductGroupChangePlanner` и `ProductGroupImportService`.
- Экспортом товаров управляет [ProductExportService](../backend/app/Services/ProductExportService.php):
  он подготавливает колонки и выборку с прежними фильтрами, загружает связи порциями
  по 500 товаров, записывает аудит после успешного закрытия книги и удаляет временный
  файл при ошибке записи или аудита. [ProductExportColumns](../backend/app/Support/ProductExportColumns.php)
  сохраняет упорядоченные характеристики и число колонок изображений;
  [ProductExportRowMapper](../backend/app/Services/ProductExportRowMapper.php) преобразует
  загруженный товар в строки «Товары» и «SEO товаров», включая подписи и экранирование
  списков. [ProductExportWorkbookWriter](../backend/app/Services/ProductExportWorkbookWriter.php)
  настраивает три листа, оформление и фильтры, потоково записывает строки и закрывает
  writer при успехе и отказе. После выдачи файла его удаление остаётся у HTTP response.
- Шаблоны цен, групп и категории, отчёты ошибок цен и групп и экспорт товаров
  используют [ExcelWorkbookFormat](../backend/app/Support/ExcelWorkbookFormat.php)
  для создания ячеек и общего стиля заголовка. Исходные строки остаются текстом,
  включая ведущие нули и значения с `=`. Высоты, ширины, форматы цен и дат,
  правила списков и предметные преобразования остаются в своих генераторах.
- Шаблоны товаров категории и групп используют
  [ExcelTemplateXml](../backend/app/Support/ExcelTemplateXml.php) для жизненного цикла
  ZIP, чтения и записи XML, нормализации стилей и создания правил списков в порядке
  SpreadsheetML. Источники справочников, именованные диапазоны категории, текстовый
  формат идентификаторов и скрытые служебные ячейки ролей групп остаются у генераторов.
- [HomePageManagementService](../backend/app/Services/HomePageManagementService.php) сохраняет
  главную страницу и черновик общего оформления в одной транзакции. Объединение полей
  шапки и подвала, блокировка доступного медиа и синхронизация CMS-черновика выделены
  в отдельные методы. Порядок блокировок: `HomePage`, его медиа, `Page`, медиа черновика;
  аудит записывается после синхронизации связей. Сохранение не изменяет опубликованный
  снимок; публикацией контента и оформления управляют отдельные сценарии.
- [AuditEventPresenter](../backend/app/Support/AuditEventPresenter.php) формирует читаемые
  детали аудита отдельными правилами снимков и изменений полей, переходов статусов
  и ответственных, служебных данных импорта. Перечень служебных полей и порядок вывода
  явные; форматирование скалярных и вложенных значений не обращается к БД.
  `AuditLogResource` сохраняет объединение деталей и исторической идентичности объекта,
  а маскирование metadata до записи остаётся в `AuditLogService`.
- [RichTextContent](../backend/app/Support/RichTextContent.php) ограничивает размер
  сериализованного документа, глубину и число узлов, обходит дерево и собирает обычный
  текст с разделителями блоков. [RichTextNodeValidator](../backend/app/Support/RichTextNodeValidator.php)
  проверяет типы и поля узлов, непосредственные дочерние блоки, атрибуты, оформление
  и ссылки без рекурсивного обхода. Страницы, аккордеоны и юридические документы
  используют общий `toPlainText`; правила обязательного текста задаются потребителями.
- Правила хранения аудита и исключения ПДн из обычных логов находятся в
  [LOGGING.md](LOGGING.md), а политика хранения и удаления ПДн — в
  [PERSONAL_DATA_LIFECYCLE.md](PERSONAL_DATA_LIFECYCLE.md).

## 3. Admin

Vue 3 SPA на TypeScript, Vite, Vue Router и Pinia использует декларативные
маршруты и feature-структуру. Обязательные правила находятся в
[Admin AGENTS.md](../frontend/admin/AGENTS.md).

| Каталог | Ответственность |
| --- | --- |
| [src/router](../frontend/admin/src/router), [src/views](../frontend/admin/src/views) | Маршруты, проверка доступа и тонкая композиция экрана. |
| [src/features](../frontend/admin/src/features) | Доменные сценарии. Компоненты показывают данные и передают события, composables координируют состояние и действия, services инкапсулируют endpoints и mapping. |
| [src/layouts](../frontend/admin/src/layouts), [src/stores](../frontend/admin/src/stores) | Оболочка приложения и глобальное состояние, включая сессию и права. |
| [src/components/ui](../frontend/admin/src/components/ui), [src/components/shared](../frontend/admin/src/components/shared) | Общие UI primitives и недоменные составные компоненты. Features используют их без обратных зависимостей. |
| [src/services](../frontend/admin/src/services) | Общий HTTP-транспорт, аутентификация и нормализация ошибок. Feature services используют [api.ts](../frontend/admin/src/services/api.ts). |
| [src/styles](../frontend/admin/src/styles) | Глобальные стили и design tokens Seller UI-kit. |

Визуальные источники — Seller UI-kit и design tokens проекта. Утверждённое
направление описывает [план Seller-редизайна](ADMIN_SELLER_REDESIGN_PLAN.md).
Правила приёмки общие для Admin и Client. [UI_DESIGN_REVIEW.md](UI_DESIGN_REVIEW.md).

### Загрузка маршрутов Admin

[Vue Router](../frontend/admin/src/router/index.ts) загружает экраны через
динамические импорты, включая UI-kit. Восстановление сессии и проверка прав
происходят до запроса кода защищённого экрана. Три рабочие области импорта
удерживаются в `KeepAlive` между SPA-переходами в рамках сессии и набора прав.

Excel-сценарии цен/статусов и групп используют общие шаги
[ProductExcelImportWorkspace](../frontend/admin/src/features/products/components/ProductExcelImportWorkspace.vue)
и [useProductExcelImport](../frontend/admin/src/features/products/composables/useProductExcelImport.ts).
Тексты и API каждого сценария остаются в его workspace/composable. Общий
[ProductImportStatus](../frontend/admin/src/features/products/components/ProductImportStatus.vue)
показывает состояние и результат также для товаров и ZIP с изображениями;
отчёт доступен по `has_error_file`, а `failed` не показывает значок успеха.
Прогресс рассчитан одной функцией для строк Excel и папок ZIP; без известного
итога активное задание показывает неопределённый прогресс.
[useFileImport](../frontend/admin/src/features/products/composables/useFileImport.ts)
владеет передачей файла, скачиванием и последовательным опросом. После сетевого
сбоя опрос возобновляется явно; уход на другой SPA-маршрут сохраняет задание,
а размонтирование при выходе из сессии прекращает опрос и применение поздних ответов.

Если чанк текущего перехода недоступен, [App.vue](../frontend/admin/src/App.vue)
показывает диалог Seller UI-kit. При SPA-переходе можно остаться на открытой
странице. Действие «Обновить страницу» повторно открывает целевой адрес с
query-параметрами и фрагментом, включая ошибку при прямом входе.

## 4. Client

Nuxt 4 на Vue 3 и TypeScript отвечает за SSR публичной витрины. Тонкие
[app/pages](../frontend/client/app/pages) связывают параметры маршрута,
page-level загрузку, SEO и доменные сценарии из
[app/features](../frontend/client/app/features). Общие компоненты, composables
и API services находятся в `app/` на одном уровне с features. Nitro
[server/routes](../frontend/client/server/routes) обслуживает технические SEO
маршруты. Каталог, цены, наличие и оформление заказов остаются в Laravel.

Модуль товара определяет общие типы карточки и единицы продажи. Корзина использует
тип единицы продажи, а каталог расширяет карточку для своей выдачи. CMS-блок и
основной каталог передают в сервис параметры своего сценария и используют общее
преобразование URL товарных изображений.
[Типы товара](../frontend/client/app/features/product/types/product.ts),
[типы каталога](../frontend/client/app/features/catalog/types/catalog.ts),
[сервис каталога](../frontend/client/app/features/catalog/services/catalog.ts).

Публичные страницы получают опубликованный контент. Для предпросмотра Admin
открывает тот же Nuxt-рендер в защищённом маршруте. Сохранённый черновик
загружается после подтверждения доступа и остаётся вне SSR payload.

Главная, информационные страницы и предпросмотр преобразуют блоки через
[contentBlocks.ts](../frontend/client/app/services/contentBlocks.ts).
[siteAppearance.ts](../frontend/client/app/services/siteAppearance.ts) загружает
публичное оформление и преобразует шапку и подвал для обоих режимов.
[siteUrls.ts](../frontend/client/app/utils/siteUrls.ts) проверяет ссылки из CMS
и разрешает адреса изображений относительно публичного API, сохраняя пути
к встроенным изображениям витрины. Сервисы страниц и предпросмотра сохраняют
свои правила загрузки и значения SEO по умолчанию.

Точные границы Nuxt определяет [Client AGENTS.md](../frontend/client/AGENTS.md),
визуальные паттерны — [CLIENT_UI_KIT.md](CLIENT_UI_KIT.md), а порядок
приёмки — [UI_DESIGN_REVIEW.md](UI_DESIGN_REVIEW.md).
