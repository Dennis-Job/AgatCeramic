# Повторное ревью сложности и границ модулей — 2026-12-29

> **Статус.** Исторический отчёт TASK-A167 на дату проверки. Действующее состояние
> и обязательные проверки описаны в [CURRENT_STATE.md](CURRENT_STATE.md) и [CI.md](CI.md).

## Область и материалы проверки

- **Ревизия.** `0a30a96e`; рабочее дерево до начала задачи чистое. Исходная
  ревизия аудита — `60a00f85`. Проверены Backend, Admin и Client после TASK-A135–A166.
- **Метод.** Повторный запуск архитектурного анализатора, чтение вызывающего кода
  и тестов, раздельный разбор script/template/style Vue. Три независимых агента
  проверили приложения; основной автор сверил метрики, спорные выводы, примеры
  и состав проверок с исходниками. Правила — [CODE_QUALITY_REVIEW.md](CODE_QUALITY_REVIEW.md),
  [ARCHITECTURE.md](ARCHITECTURE.md) и AGENTS.md трёх приложений.
- **Решения.** Превышение порога требует оценки ответственности, а не обязательного
  дробления. Таблицы ниже фиксируют сохранение кода либо проверяемую последующую
  работу. Они не являются исключениями анализатора и не ослабляют пороги.
- **Границы.** Runtime-код, API, БД, permissions и UI не изменялись. Ревью не
  подтверждает отсутствие всех дефектов или прохождение полного CI. Браузерная
  визуальная приёмка и UI Design Guard для документальной задачи не применяются.

## Результаты

| Наблюдение | Решение |
| --- | --- |
| Методов PHP выше порогов стало 77 вместо 90 | Все оставшиеся методы разобраны ниже; автоматические правила сохранены. |
| Большие Vue-файлы содержат разные доли логики, разметки и стилей | Самостоятельную загрузку и доменные правила оценивали отдельно от декларативного объёма. |
| Старый ответ поиска сотрудников может заменить новый результат | [TASK-A178](../tasks/DONE.md#task-a178--защита-списка-сотрудников-от-запоздалых-ответов) завершена 2026-12-30; исправление подтверждено unit-тестами и в Chromium. |
| Паузы и cleanup таймера HomeHero не закреплены отдельными детерминированными тестами | [TASK-A179](../tasks/DONE.md#task-a179--проверка-пауз-и-жизненного-цикла-слайдера-главной) завершена 2026-12-29; исходное замечание было пробелом покрытия, а не установленным дефектом. |
| Проверки Frontend пока не контролируют сложность и направления зависимостей автоматически | Ручной разбор остаётся обязательным; автоматизация уже учтена в [TASK-A169](../tasks/DONE.md#task-a169--контроль-новых-нарушений-и-сложности-кода-в-ci). |

## Backend

Проверено HEAD `0a30a96e` относительно `60a00f85`. Текущий неизменённый ArchitectureGuard применён к обоим `backend/app`; PHP Parser установленной версии один. Guard-файл между ревизиями не менялся. Архив baseline из Git не включает локальные материалы.

| Метрика | 60a00f85 | 0a30a96e | Изменение |
| --- | ---: | ---: | ---: |
| Методы с сигналами | 90 | 77 | −13 |
| Длина >40 | 52 | 43 | −9 |
| Complexity >10 | 76 | 63 | −13 |
| Оба порога | 38 | 29 | −9 |
| Классы >250 | 0 | 0 | 0 |

Блокирующих нарушений нет, allowlist пуст. Ручная AST-проверка текущих Controller не нашла классов >150 строк. Снижение количества сигналов не является доказательством устранения всех рисков.

### Решения по всем текущим сигналам

Ссылки на тесты — существующие свидетельства контрактов соответствующей области. Это не заявление о branch coverage: отдельные непокрытые сценарии перечислены ниже. L/CC — строки/цикломатическая сложность.

| Метод | L/CC | Решение и причина | Тесты |
| --- | ---: | --- | --- |
| [Console\Commands\BootstrapSuperAdminCommand::handle()](../backend/app/Console/Commands/BootstrapSuperAdminCommand.php) | 51/12 | Сохранить: CLI собирает/проверяет аргументы и передаёт единственное создание в bootstrap service; production gate и обработка ошибок принадлежат адаптеру. | [Feature/Console/BootstrapSuperAdminCommandTest](../backend/tests/Feature/Console/BootstrapSuperAdminCommandTest.php) |
| [Console\Commands\MigrateProductCollections::handle()](../backend/app/Console/Commands/MigrateProductCollections.php) | 51/14 | Сохранить: CLI проверяет backup, maintenance, actor и выбор категорий; scan/apply уже вынесены в сервис. | [Feature/Console/MigrateProductCollectionsTest](../backend/tests/Feature/Console/MigrateProductCollectionsTest.php) |
| [Console\Commands\MigrateStandaloneProducts::handle()](../backend/app/Console/Commands/MigrateStandaloneProducts.php) | 116/26 | Отдельная задача TASK-A181: CLI одновременно выбирает legacy-данные, переносит товары/значения/изображения, создаёт группы и компенсирует файлы; нужен application use case с прежним CLI-контрактом. | [Feature/Api/StandaloneProductManagementTest](../backend/tests/Feature/Api/StandaloneProductManagementTest.php) |
| [Console\Commands\MigrateStandaloneProducts::inferAxes()](../backend/app/Console/Commands/MigrateStandaloneProducts.php) | 42/10 | Сохранить inferAxes при переносе TASK-A181: одна проверка различающих axis tuples с ранними отказами; формальная длина 42 не требует нового слоя. | [Feature/Api/StandaloneProductManagementTest](../backend/tests/Feature/Api/StandaloneProductManagementTest.php) |
| [Http\Requests\Api\V1\Admin\ReplaceProductRelationsRequest::after()](../backend/app/Http/Requests/Api/V1/Admin/ReplaceProductRelationsRequest.php) | 38/11 | Сохранить: один cross-field validator запрета self/reverse relation; нормализация ID нужна перед единственным read query, записи нет. | [Feature/Api/ProductRelationManagementTest](../backend/tests/Feature/Api/ProductRelationManagementTest.php) |
| [Http\Requests\Api\V1\Admin\ReplaceStoreWorkingHoursRequest::workingHours()](../backend/app/Http/Requests/Api/V1/Admin/ReplaceStoreWorkingHoursRequest.php) | 31/17 | Сохранить: типизированная проекция validated hours и проверка одного интервала; булевы guards объясняют complexity, другой workflow отсутствует. | [Feature/Api/StoreManagementTest](../backend/tests/Feature/Api/StoreManagementTest.php) |
| [Http\Requests\Api\V1\Admin\ReplaceStoreWorkingHoursRequest::after()](../backend/app/Http/Requests/Api/V1/Admin/ReplaceStoreWorkingHoursRequest.php) | 19/12 | Сохранить: типизированная проекция validated hours и проверка одного интервала; булевы guards объясняют complexity, другой workflow отсутствует. | [Feature/Api/StoreManagementTest](../backend/tests/Feature/Api/StoreManagementTest.php) |
| [Http\Requests\Api\V1\Admin\UpdateHomePageRequest::rules()](../backend/app/Http/Requests/Api/V1/Admin/UpdateHomePageRequest.php) | 127/7 | Сохранить: декларативная карта полей с локальными общими правилами и двумя проходами совместимости partial input; перенос карты в классы не отделяет самостоятельную обязанность. | [Feature/Api/HomePageManagementTest](../backend/tests/Feature/Api/HomePageManagementTest.php); [Feature/Api/NavigationSubmenusTest](../backend/tests/Feature/Api/NavigationSubmenusTest.php) |
| [Http\Resources\AuditLogResource::details()](../backend/app/Http/Resources/AuditLogResource.php) | 46/18 | Сохранить: детали строятся из уже подготовленных metadata/identity, SQL и mutation отсутствуют; предметное представление вынесено в AuditEventPresenter. | [Feature/Audit/AuditPresentationTest](../backend/tests/Feature/Audit/AuditPresentationTest.php); [Feature/Api/AuditLogApiTest](../backend/tests/Feature/Api/AuditLogApiTest.php) |
| [Jobs\ProcessProductImport::handle()](../backend/app/Jobs/ProcessProductImport.php) | 52/13 | Сохранить: явный dispatcher четырёх операций и lifecycle complete/continue; чтение, planning и запись делегированы специализированным сервисам. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Api/CategoryProductImportTest](../backend/tests/Feature/Api/CategoryProductImportTest.php); [Integration/ProductImportQueueTest](../backend/tests/Integration/ProductImportQueueTest.php) |
| [Providers\AppServiceProvider::boot()](../backend/app/Providers/AppServiceProvider.php) | 78/11 | Сохранить: декларативная регистрация policy/rate limiter/password-reset callback — штатная framework boot boundary; вынесение регистраций скроет конфигурацию. | [Feature/Authorization/AdministrativePoliciesTest](../backend/tests/Feature/Authorization/AdministrativePoliciesTest.php); [Feature/Api/ApiRateLimitTest](../backend/tests/Feature/Api/ApiRateLimitTest.php); [Feature/Api/AdminPasswordResetTest](../backend/tests/Feature/Api/AdminPasswordResetTest.php) |
| [Queries\AuditLogQuery::paginate()](../backend/app/Queries/AuditLogQuery.php) | 39/17 | Сохранить: единая выборка журнала с фильтрами и подготовкой metadata для ресурса; отдельные фильтры не обслуживают независимые сценарии. | [Feature/Api/AuditLogApiTest](../backend/tests/Feature/Api/AuditLogApiTest.php); [Feature/Audit/AuditPresentationTest](../backend/tests/Feature/Audit/AuditPresentationTest.php) |
| [Queries\ContactRequestQuery::paginate()](../backend/app/Queries/ContactRequestQuery.php) | 38/15 | Сохранить: одна paginated read projection с поиском/назначением/статусом, включая канонический телефон; HTTP-типов и mutation нет. | [Feature/Api/ContactAssignmentTest](../backend/tests/Feature/Api/ContactAssignmentTest.php); [Feature/Api/PhoneNumberContractTest](../backend/tests/Feature/Api/PhoneNumberContractTest.php); [Feature/Api/ContactWorkflowTest](../backend/tests/Feature/Api/ContactWorkflowTest.php) |
| [Queries\OrderQuery::filteredOrders()](../backend/app/Queries/OrderQuery.php) | 42/17 | Сохранить: общий builder заказов уже отделён от pagination и consumers; ветви описывают необязательные фильтры одной выборки. | [Feature/Api/AdminOrderWorkspaceTest](../backend/tests/Feature/Api/AdminOrderWorkspaceTest.php); [Feature/Api/PhoneNumberContractTest](../backend/tests/Feature/Api/PhoneNumberContractTest.php) |
| [Queries\ProductQuery::matching()](../backend/app/Queries/ProductQuery.php) | 35/11 | Сохранить: единый builder общего списка/экспорта, значения уже проверены; отдельный search метод и детерминированные фильтры. | [Feature/Api/ProductSearchFilterTest](../backend/tests/Feature/Api/ProductSearchFilterTest.php); [Feature/Api/ProductExportTest](../backend/tests/Feature/Api/ProductExportTest.php) |
| [Queries\PublicCatalogAttributeQuery::apply()](../backend/app/Queries/PublicCatalogAttributeQuery.php) | 54/22 | Сохранить: адаптер типизированных JSON-предикатов для PostgreSQL/SQLite и distinct значений; SQL/type guards принадлежат data layer, HTTP-разбор отсутствует. | [Feature/Api/PublicCatalogAttributeChoiceTest](../backend/tests/Feature/Api/PublicCatalogAttributeChoiceTest.php); [Feature/Api/PublicCatalogFilterTest](../backend/tests/Feature/Api/PublicCatalogFilterTest.php); [Feature/Api/PublicCatalogFilterOptionsTest](../backend/tests/Feature/Api/PublicCatalogFilterOptionsTest.php) |
| [Queries\PublicCatalogAttributeQuery::actualValues()](../backend/app/Queries/PublicCatalogAttributeQuery.php) | 39/17 | Сохранить: адаптер типизированных JSON-предикатов для PostgreSQL/SQLite и distinct значений; SQL/type guards принадлежат data layer, HTTP-разбор отсутствует. | [Feature/Api/PublicCatalogAttributeChoiceTest](../backend/tests/Feature/Api/PublicCatalogAttributeChoiceTest.php); [Feature/Api/PublicCatalogFilterTest](../backend/tests/Feature/Api/PublicCatalogFilterTest.php); [Feature/Api/PublicCatalogFilterOptionsTest](../backend/tests/Feature/Api/PublicCatalogFilterOptionsTest.php) |
| [Queries\PublicCatalogQuery::products()](../backend/app/Queries/PublicCatalogQuery.php) | 36/15 | Сохранить: products и scope формируют одну public read selection; критерии уже проверены Request, JSON-применение вынесено, представление отделено. | [Feature/Api/PublicCatalogPageTest](../backend/tests/Feature/Api/PublicCatalogPageTest.php); [Feature/Api/PublicCatalogFilterTest](../backend/tests/Feature/Api/PublicCatalogFilterTest.php); [Feature/Api/PublicCatalogPaginationTest](../backend/tests/Feature/Api/PublicCatalogPaginationTest.php) |
| [Queries\PublicCatalogQuery::scope()](../backend/app/Queries/PublicCatalogQuery.php) | 21/11 | Сохранить: products и scope формируют одну public read selection; критерии уже проверены Request, JSON-применение вынесено, представление отделено. | [Feature/Api/PublicCatalogPageTest](../backend/tests/Feature/Api/PublicCatalogPageTest.php); [Feature/Api/PublicCatalogFilterTest](../backend/tests/Feature/Api/PublicCatalogFilterTest.php); [Feature/Api/PublicCatalogPaginationTest](../backend/tests/Feature/Api/PublicCatalogPaginationTest.php) |
| [Rules\SafeSiteUrl::validate()](../backend/app/Rules/SafeSiteUrl.php) | 24/13 | Сохранить: короткий единый предикат допустимого URL; complexity создают защитные guards и два формата, деление ухудшит обозримость правила. | [Feature/Api/HomePageManagementTest](../backend/tests/Feature/Api/HomePageManagementTest.php); [Feature/Api/GridBannerLinksTest](../backend/tests/Feature/Api/GridBannerLinksTest.php) |
| [Rules\StoreMapEmbed::matches()](../backend/app/Rules/StoreMapEmbed.php) | 18/16 | Сохранить: один короткий allowlist predicate scheme/authority/path; набор guards сам по себе не означает нескольких обязанностей. | [Feature/Api/StoreManagementTest](../backend/tests/Feature/Api/StoreManagementTest.php) |
| [Services\AdminUserManagementService::lockRolesAndAuthorizeMutation()](../backend/app/Services/AdminUserManagementService.php) | 31/11 | Сохранить: авторизация мутации ролей выполняется после общего упорядоченного lock, перед изменением данных; отделение ветвей размоет проверяемую границу. | [Feature/Api/AdminEmployeeDelegationTest](../backend/tests/Feature/Api/AdminEmployeeDelegationTest.php); [Integration/PostgresAdminUserConcurrencyTest](../backend/tests/Integration/PostgresAdminUserConcurrencyTest.php) |
| [Services\AttributeManagementService::update()](../backend/app/Services/AttributeManagementService.php) | 56/15 | Сохранить: update — атомарная смена определения, options — узкая нормализация списка; проверки прежних значений/аудит и replacement уже выделены. | [Feature/Api/AttributeManagementTest](../backend/tests/Feature/Api/AttributeManagementTest.php); [Integration/PostgresCatalogConcurrencyTest](../backend/tests/Integration/PostgresCatalogConcurrencyTest.php) |
| [Services\AttributeManagementService::options()](../backend/app/Services/AttributeManagementService.php) | 21/12 | Сохранить: update — атомарная смена определения, options — узкая нормализация списка; проверки прежних значений/аудит и replacement уже выделены. | [Feature/Api/AttributeManagementTest](../backend/tests/Feature/Api/AttributeManagementTest.php); [Integration/PostgresCatalogConcurrencyTest](../backend/tests/Integration/PostgresCatalogConcurrencyTest.php) |
| [Services\AttributeValueValidator::isValid()](../backend/app/Services/AttributeValueValidator.php) | 17/14 | Сохранить: компактная чистая match-таблица типов; условия multiselect принадлежат одному предикату. | [Unit/Services/AttributeValueValidatorTest](../backend/tests/Unit/Services/AttributeValueValidatorTest.php) |
| [Services\CallbackMailService::send()](../backend/app/Services/CallbackMailService.php) | 39/13 | Сохранить: одна транзакционная попытка доставки, lock/attempt/status и безопасный отказ транспорта; содержание письма и transport safety отделены. | [Feature/Api/CallbackNotificationTest](../backend/tests/Feature/Api/CallbackNotificationTest.php); [Feature/Api/ContactMailNotificationTest](../backend/tests/Feature/Api/ContactMailNotificationTest.php); [Integration/RedisQueueDeliveryTest](../backend/tests/Integration/RedisQueueDeliveryTest.php) |
| [Services\CatalogAttributeIntegrityService::assertValuesMatchCategory()](../backend/app/Services/CatalogAttributeIntegrityService.php) | 45/10 | Сохранить: один invariant значений относительно категории (архивность/назначение/тип/обязательность), чистая проверка типа делегирована. | [Feature/Api/CategoryAttributeManagementTest](../backend/tests/Feature/Api/CategoryAttributeManagementTest.php); [Feature/Api/ProductAttributeValueManagementTest](../backend/tests/Feature/Api/ProductAttributeValueManagementTest.php); [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php) |
| [Services\CategoryManagementService::update()](../backend/app/Services/CategoryManagementService.php) | 47/21 | Сохранить: единая транзакция категории с lock дерева, SKU-переносом, документами, redirect и audit; отдельные проверки/интеграции делегированы. | [Feature/Api/CategoryManagementTest](../backend/tests/Feature/Api/CategoryManagementTest.php); [Feature/Api/CategoryImageCleanupTest](../backend/tests/Feature/Api/CategoryImageCleanupTest.php); [Integration/PostgresCatalogConcurrencyTest](../backend/tests/Integration/PostgresCatalogConcurrencyTest.php) |
| [Services\CategoryProductImportService::process()](../backend/app/Services/CategoryProductImportService.php) | 52/13 | Сохранить: orchestration одной строки и checkpoint в общей транзакции с вложенным rollback; лимит времени/чанка и resume должны оставаться обозримы. | [Feature/Api/CategoryProductImportTest](../backend/tests/Feature/Api/CategoryProductImportTest.php); [Integration/ProductImportQueueRecoveryTest](../backend/tests/Integration/ProductImportQueueRecoveryTest.php) |
| [Services\ContactStatusManagementService::update()](../backend/app/Services/ContactStatusManagementService.php) | 45/6 | Сохранить: атомарный переход состояния+history+audit; длина обусловлена контрактными ошибками, enum владеет разрешёнными переходами. | [Feature/Api/ContactWorkflowTest](../backend/tests/Feature/Api/ContactWorkflowTest.php) |
| [Services\ImportSubmissionService::submitProductWorkbook()](../backend/app/Services/ImportSubmissionService.php) | 48/5 | Сохранить: одна операция private source + import + audit + after-commit dispatch, с компенсацией source при отказе; validate/store/dispatch уже отдельные зависимости. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Audit/ImportExportAuditTest](../backend/tests/Feature/Audit/ImportExportAuditTest.php); [Integration/ProductImportQueueTest](../backend/tests/Integration/ProductImportQueueTest.php) |
| [Services\LegacyCollectionPreflight::scan()](../backend/app/Services/LegacyCollectionPreflight.php) | 78/31 | Сохранить: специализированный read-only preflight уже отделён от apply; глобальные индексы имён/осей нужны для межстрочной неоднозначности. Риск непокрытых ветвей — TASK-A182; класс/методы ради метрики не добавлять. | [Feature/Console/MigrateProductCollectionsTest](../backend/tests/Feature/Console/MigrateProductCollectionsTest.php) |
| [Services\MediaThumbnailService::create()](../backend/app/Services/MediaThumbnailService.php) | 44/14 | Сохранить: единый lifecycle decode/resample/encode/store thumbnail с границами ресурсов; другой workflow отсутствует. | [Feature/Api/MediaLibraryTest](../backend/tests/Feature/Api/MediaLibraryTest.php) |
| [Services\OrderConfirmationService::send()](../backend/app/Services/OrderConfirmationService.php) | 48/16 | Сохранить: одна locked попытка доставки с проверкой anonymization и согласованным с retention порядком order→delivery; transport safety и Mail-классы отделены. | [Feature/Api/OrderConfirmationTest](../backend/tests/Feature/Api/OrderConfirmationTest.php); [Feature/Api/OrderMailDeliveryTest](../backend/tests/Feature/Api/OrderMailDeliveryTest.php); [Integration/RedisQueueDeliveryTest](../backend/tests/Integration/RedisQueueDeliveryTest.php) |
| [Services\OrderCreationService::createInTransaction()](../backend/app/Services/OrderCreationService.php) | 70/7 | Сохранить: единая атомарная последовательность idempotency→cart/items/products locks→order/items→mail intent; snapshots/amount/number вынесены. | [Feature/Api/OrderCreationTest](../backend/tests/Feature/Api/OrderCreationTest.php); [Feature/Api/OrderConfirmationTest](../backend/tests/Feature/Api/OrderConfirmationTest.php); [Integration/PostgresReadableOrderNumberTest](../backend/tests/Integration/PostgresReadableOrderNumberTest.php) |
| [Services\OrderStatusManagementService::update()](../backend/app/Services/OrderStatusManagementService.php) | 43/8 | Сохранить: один переход заказа, проверка terminal/current/target и атомарная history/audit; разбиение потеряет общий сценарий. | [Feature/Api/OrderStatusManagementTest](../backend/tests/Feature/Api/OrderStatusManagementTest.php); [Feature/Api/OrderStatusHistoryTest](../backend/tests/Feature/Api/OrderStatusHistoryTest.php) |
| [Services\PageManagementService::update()](../backend/app/Services/PageManagementService.php) | 38/15 | Сохранить: единое сохранение draft со старым body-контрактом, media и синхронизацией home; lock order явен, публикация отделена. | [Feature/Api/PageManagementTest](../backend/tests/Feature/Api/PageManagementTest.php); [Feature/Api/PageBlockContentTest](../backend/tests/Feature/Api/PageBlockContentTest.php); [Feature/Api/HomePageManagementTest](../backend/tests/Feature/Api/HomePageManagementTest.php) |
| [Services\PhoneNumberNormalizationService::normalizeRow()](../backend/app/Services/PhoneNumberNormalizationService.php) | 43/13 | Сохранить: одна locked строка с неизменностью nullable/невалидных значений и особым совместимым phones-контрактом; applies только разрешённую нормализацию. | [Feature/PhoneNumberNormalizationTest](../backend/tests/Feature/PhoneNumberNormalizationTest.php); [Feature/Api/PhoneNumberContractTest](../backend/tests/Feature/Api/PhoneNumberContractTest.php) |
| [Services\ProductAttributeValueManagementService::replace()](../backend/app/Services/ProductAttributeValueManagementService.php) | 70/11 | Сохранить: один атомарный replacement с синхронизацией shared group values, revalidate и аудитом всех участников; category/group context lock уже выделен. | [Feature/Api/ProductAttributeValueManagementTest](../backend/tests/Feature/Api/ProductAttributeValueManagementTest.php); [Feature/Api/ProductGroupCharacteristicRolesTest](../backend/tests/Feature/Api/ProductGroupCharacteristicRolesTest.php); [Integration/PostgresCatalogConcurrencyTest](../backend/tests/Integration/PostgresCatalogConcurrencyTest.php) |
| [Services\ProductCollectionImportResolver::resolve()](../backend/app/Services/ProductCollectionImportResolver.php) | 24/13 | Сохранить: одно разрешение absent/null/value коллекции по бренду; compatibility конфликт со старой колонкой — часть того же правила; известный header debt TASK-A172 отдельно. | [Feature/Api/ProductCollectionImportTest](../backend/tests/Feature/Api/ProductCollectionImportTest.php); [Integration/ProductImportQueueTest](../backend/tests/Integration/ProductImportQueueTest.php) |
| [Services\ProductCollectionManagementService::update()](../backend/app/Services/ProductCollectionManagementService.php) | 32/13 | Сохранить: одна мутация коллекции после brand locks с ограничением assigned brand, redirect, media и audit; validators уже отдельные методы. | [Feature/Api/ProductCollectionManagementTest](../backend/tests/Feature/Api/ProductCollectionManagementTest.php); [Feature/Api/ProductCollectionConstraintTest](../backend/tests/Feature/Api/ProductCollectionConstraintTest.php); [Integration/PostgresCatalogConcurrencyTest](../backend/tests/Integration/PostgresCatalogConcurrencyTest.php) |
| [Services\ProductGroupChangePlanner::prepareReferences()](../backend/app/Services/ProductGroupChangePlanner.php) | 32/12 | Сохранить: prepareReferences пакетно собирает ссылки, planRow маршрутизирует один типизированный action и делегирует подробную строку; parsing/запись отделены. | [Feature/Services/ProductGroupChangePlannerTest](../backend/tests/Feature/Services/ProductGroupChangePlannerTest.php); [Feature/Api/ProductGroupImportTest](../backend/tests/Feature/Api/ProductGroupImportTest.php) |
| [Services\ProductGroupChangePlanner::planRow()](../backend/app/Services/ProductGroupChangePlanner.php) | 27/12 | Сохранить: prepareReferences пакетно собирает ссылки, planRow маршрутизирует один типизированный action и делегирует подробную строку; parsing/запись отделены. | [Feature/Services/ProductGroupChangePlannerTest](../backend/tests/Feature/Services/ProductGroupChangePlannerTest.php); [Feature/Api/ProductGroupImportTest](../backend/tests/Feature/Api/ProductGroupImportTest.php) |
| [Services\ProductGroupImportRowPlanner::attributeRoles()](../backend/app/Services/ProductGroupImportRowPlanner.php) | 28/12 | Сохранить: один разбор ролей, разрешающий labels/legacy ID и исключающий пересечения; ветви относятся к одному invariant. | [Feature/Api/ProductGroupCharacteristicRolesTest](../backend/tests/Feature/Api/ProductGroupCharacteristicRolesTest.php); [Feature/Api/ProductGroupImportTest](../backend/tests/Feature/Api/ProductGroupImportTest.php) |
| [Services\ProductGroupImportService::initialize()](../backend/app/Services/ProductGroupImportService.php) | 57/14 | Сохранить: initialize выполняет один rollback preflight и durable план, reader/planner/apply уже самостоятельны; границы транзакций должны оставаться явными. | [Feature/Api/ProductGroupImportTest](../backend/tests/Feature/Api/ProductGroupImportTest.php); [Feature/Api/ProductGroupCharacteristicRolesTest](../backend/tests/Feature/Api/ProductGroupCharacteristicRolesTest.php) |
| [Services\ProductGroupImportService::itemChanges()](../backend/app/Services/ProductGroupImportService.php) | 37/27 | Сохранить initialize: один preflight с пробным apply/rollback и durable планом; itemChanges: узкий decoder persisted payload без SQL и записей, integerList уже выделен. Риск молчаливого пропуска повреждённого плана — TASK-A183. | [Feature/Api/ProductGroupImportTest](../backend/tests/Feature/Api/ProductGroupImportTest.php); [Feature/Api/ProductGroupCharacteristicRolesTest](../backend/tests/Feature/Api/ProductGroupCharacteristicRolesTest.php) |
| [Services\ProductGroupImportTemplateService::createTemplate()](../backend/app/Services/ProductGroupImportTemplateService.php) | 53/10 | Сохранить: createTemplate оркестрирует одну книгу с cleanup; addRoleHelperCells владеет одним XML helper-column layout, общий ZIP/XML lifecycle вынесен. | [Feature/Api/ProductGroupImportTest](../backend/tests/Feature/Api/ProductGroupImportTest.php); [Feature/Services/ProductExcelFormattingTest](../backend/tests/Feature/Services/ProductExcelFormattingTest.php); [Feature/Services/ExcelTemplateXmlTest](../backend/tests/Feature/Services/ExcelTemplateXmlTest.php) |
| [Services\ProductGroupImportTemplateService::addRoleHelperCells()](../backend/app/Services/ProductGroupImportTemplateService.php) | 49/14 | Сохранить: createTemplate оркестрирует одну книгу с cleanup; addRoleHelperCells владеет одним XML helper-column layout, общий ZIP/XML lifecycle вынесен. | [Feature/Api/ProductGroupImportTest](../backend/tests/Feature/Api/ProductGroupImportTest.php); [Feature/Services/ProductExcelFormattingTest](../backend/tests/Feature/Services/ProductExcelFormattingTest.php); [Feature/Services/ExcelTemplateXmlTest](../backend/tests/Feature/Services/ExcelTemplateXmlTest.php) |
| [Services\ProductGroupManagementService::applyBulk()](../backend/app/Services/ProductGroupManagementService.php) | 49/11 | Сохранить: applyBulk — атомарный компонент переноса участников между группами; snapshot/detach/rebuild/audit должны быть совместно обозримы, composition validator уже отделён. | [Feature/Services/ProductGroupCompositionTest](../backend/tests/Feature/Services/ProductGroupCompositionTest.php); [Feature/Api/ProductGroupImportTest](../backend/tests/Feature/Api/ProductGroupImportTest.php) |
| [Services\ProductImageImportArchive::inspect()](../backend/app/Services/ProductImageImportArchive.php) | 62/27 | Сохранить: один безопасный inspection ZIP с лимитами и классификацией записей; staging/DB запись отделены, guards не выносить ради числа ветвей. | [Feature/Api/ProductImageImportTest](../backend/tests/Feature/Api/ProductImageImportTest.php) |
| [Services\ProductImageImportStager::validate()](../backend/app/Services/ProductImageImportStager.php) | 32/11 | Сохранить: узкая проверка ordinal/MIME одного SKU, без записи каталога; inspection и стадия применения отделены. | [Feature/Api/ProductImageImportTest](../backend/tests/Feature/Api/ProductImageImportTest.php) |
| [Services\ProductImageManagementService::create()](../backend/app/Services/ProductImageManagementService.php) | 43/7 | Сохранить: одна атомарная upload mutation с компенсацией storage через cleanup; статус primary и audit относятся к той же операции. | [Feature/Api/ProductImageManagementTest](../backend/tests/Feature/Api/ProductImageManagementTest.php); [Feature/StorageCleanupTest](../backend/tests/Feature/StorageCleanupTest.php) |
| [Services\ProductImportGroupValidationService::validate()](../backend/app/Services/ProductImportGroupValidationService.php) | 79/15 | Сохранить: симуляция последовательного shared-state preflight, cache и дальнейшая мутация состояния нужны для согласования порядка строк; executor отдельно. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Api/ProductGroupCharacteristicRolesTest](../backend/tests/Feature/Api/ProductGroupCharacteristicRolesTest.php) |
| [Services\ProductImportPlanBuilder::build()](../backend/app/Services/ProductImportPlanBuilder.php) | 56/15 | Сохранить: один row planning loop, mapper/проверки/запись разделены; seen references и режим stop/collect errors принадлежат одному плану. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Integration/ProductImportQueueTest](../backend/tests/Integration/ProductImportQueueTest.php) |
| [Services\ProductImportRowMapper::localize()](../backend/app/Services/ProductImportRowMapper.php) | 41/27 | Сохранить: localize разрешает одну localized строку (SEO/name/unit); resolve* — отдельные контрактные пары ссылок; productPayload — декларативная нормализация+валидация строки. Нет записи, executor/planner отделены. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Api/ProductCollectionImportTest](../backend/tests/Feature/Api/ProductCollectionImportTest.php) |
| [Services\ProductImportRowMapper::resolveProduct()](../backend/app/Services/ProductImportRowMapper.php) | 16/11 | Сохранить: localize разрешает одну localized строку (SEO/name/unit); resolve* — отдельные контрактные пары ссылок; productPayload — декларативная нормализация+валидация строки. Нет записи, executor/planner отделены. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Api/ProductCollectionImportTest](../backend/tests/Feature/Api/ProductCollectionImportTest.php) |
| [Services\ProductImportRowMapper::resolveCategory()](../backend/app/Services/ProductImportRowMapper.php) | 20/11 | Сохранить: localize разрешает одну localized строку (SEO/name/unit); resolve* — отдельные контрактные пары ссылок; productPayload — декларативная нормализация+валидация строки. Нет записи, executor/planner отделены. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Api/ProductCollectionImportTest](../backend/tests/Feature/Api/ProductCollectionImportTest.php) |
| [Services\ProductImportRowMapper::resolveBrand()](../backend/app/Services/ProductImportRowMapper.php) | 22/13 | Сохранить: localize разрешает одну localized строку (SEO/name/unit); resolve* — отдельные контрактные пары ссылок; productPayload — декларативная нормализация+валидация строки. Нет записи, executor/planner отделены. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Api/ProductCollectionImportTest](../backend/tests/Feature/Api/ProductCollectionImportTest.php) |
| [Services\ProductImportRowMapper::productPayload()](../backend/app/Services/ProductImportRowMapper.php) | 51/14 | Сохранить: localize разрешает одну localized строку (SEO/name/unit); resolve* — отдельные контрактные пары ссылок; productPayload — декларативная нормализация+валидация строки. Нет записи, executor/planner отделены. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Api/ProductCollectionImportTest](../backend/tests/Feature/Api/ProductCollectionImportTest.php) |
| [Services\ProductImportTemplateCategoryValidator::parseMetadata()](../backend/app/Services/ProductImportTemplateCategoryValidator.php) | 13/11 | Сохранить: короткая pure проверка metadata marker/ID/name; compound guards обусловлены недоверенным XLSX. | [Unit/Services/ProductImportTemplateCategoryValidatorTest](../backend/tests/Unit/Services/ProductImportTemplateCategoryValidatorTest.php); [Feature/Api/CategoryProductImportTest](../backend/tests/Feature/Api/CategoryProductImportTest.php) |
| [Services\ProductImportTemplateReader::read()](../backend/app/Services/ProductImportTemplateReader.php) | 68/20 | Сохранить: один reader категории с четырьмя совместимыми header shapes, физическими строками/лимитом и cleanup; schema/category validation отделены. | [Feature/Api/CategoryProductImportTest](../backend/tests/Feature/Api/CategoryProductImportTest.php); [Feature/Services/ProductExcelFormattingTest](../backend/tests/Feature/Services/ProductExcelFormattingTest.php) |
| [Services\ProductImportTemplateSchema::headers()](../backend/app/Services/ProductImportTemplateSchema.php) | 30/16 | Сохранить: headers и editingRows — парная схема одной книги, runtime запись товаров отсутствует; доменное отображение multiselect нельзя слить с общей Excel-cell утилитой. | [Feature/Api/CategoryProductImportTest](../backend/tests/Feature/Api/CategoryProductImportTest.php); [Feature/Services/ProductExcelFormattingTest](../backend/tests/Feature/Services/ProductExcelFormattingTest.php) |
| [Services\ProductImportTemplateSchema::editingRows()](../backend/app/Services/ProductImportTemplateSchema.php) | 40/14 | Сохранить: headers и editingRows — парная схема одной книги, runtime запись товаров отсутствует; доменное отображение multiselect нельзя слить с общей Excel-cell утилитой. | [Feature/Api/CategoryProductImportTest](../backend/tests/Feature/Api/CategoryProductImportTest.php); [Feature/Services/ProductExcelFormattingTest](../backend/tests/Feature/Services/ProductExcelFormattingTest.php) |
| [Services\ProductImportTemplateWriter::create()](../backend/app/Services/ProductImportTemplateWriter.php) | 103/25 | Сохранить текущие границы: единый workbook writer с lookup deduplication/hidden sheet/instructions/cleanup; schema и XML validation отделены. Неверный текст инструкции уже TASK-A173. | [Feature/Api/CategoryProductImportTest](../backend/tests/Feature/Api/CategoryProductImportTest.php); [Feature/Services/ProductExcelFormattingTest](../backend/tests/Feature/Services/ProductExcelFormattingTest.php) |
| [Services\ProductImportValueParser::boolean()](../backend/app/Services/ProductImportValueParser.php) | 13/12 | Сохранить: короткий pure boolean parser с явными эквивалентами technical/localized values; одна конверсия, отказ единый. | [Feature/Api/ProductImportTest](../backend/tests/Feature/Api/ProductImportTest.php); [Feature/Api/CategoryProductImportTest](../backend/tests/Feature/Api/CategoryProductImportTest.php) |
| [Services\ProductManagementService::update()](../backend/app/Services/ProductManagementService.php) | 44/17 | Сохранить: один атомарный update с порядком category/product locks, collection/completeness/redirect/audit; решение TASK-A153 подтверждается потребителями. | [Feature/ProductMutationBoundaryTest](../backend/tests/Feature/ProductMutationBoundaryTest.php); [Feature/ProductDeletionBoundaryTest](../backend/tests/Feature/ProductDeletionBoundaryTest.php); [Feature/Api/ProductManagementTest](../backend/tests/Feature/Api/ProductManagementTest.php); [Integration/PostgresCatalogConcurrencyTest](../backend/tests/Integration/PostgresCatalogConcurrencyTest.php) |
| [Services\ProductPriceStatusImportService::initialize()](../backend/app/Services/ProductPriceStatusImportService.php) | 42/7 | Сохранить: initialize фиксирует durable items/errors, process — ровно одна locked row mutation+checkpoint; parser и product mutation отдельны. | [Feature/Api/ProductPriceStatusImportTest](../backend/tests/Feature/Api/ProductPriceStatusImportTest.php) |
| [Services\ProductPriceStatusImportService::process()](../backend/app/Services/ProductPriceStatusImportService.php) | 41/15 | Сохранить: initialize фиксирует durable items/errors, process — ровно одна locked row mutation+checkpoint; parser и product mutation отдельны. | [Feature/Api/ProductPriceStatusImportTest](../backend/tests/Feature/Api/ProductPriceStatusImportTest.php) |
| [Services\ProductPriceStatusTemplateService::addBooleanValidation()](../backend/app/Services/ProductPriceStatusTemplateService.php) | 42/10 | Отдельная задача TASK-A184: addBooleanValidation вручную повторяет ZIP/XML/dataValidation insertion уже существующего ExcelTemplateXml; замена общим helper улучшит DRY, без расширения классов. | [Feature/Api/ProductPriceStatusImportTest](../backend/tests/Feature/Api/ProductPriceStatusImportTest.php); [Unit/Support/ExcelTemplateXmlTest](../backend/tests/Unit/Support/ExcelTemplateXmlTest.php) |
| [Services\ProductPriceStatusWorkbookReader::read()](../backend/app/Services/ProductPriceStatusWorkbookReader.php) | 58/21 | Сохранить: read — одна специализированная 3-sheet schema/lifecycle; validate — компактная проверка SKU/price/status этой схемы; механическое splitting не нужно. Windows error cleanup оценить отдельно TASK-A185. | [Feature/Api/ProductPriceStatusImportTest](../backend/tests/Feature/Api/ProductPriceStatusImportTest.php) |
| [Services\ProductPriceStatusWorkbookReader::validate()](../backend/app/Services/ProductPriceStatusWorkbookReader.php) | 35/16 | Сохранить: read — одна специализированная 3-sheet schema/lifecycle; validate — компактная проверка SKU/price/status этой схемы; механическое splitting не нужно. Windows error cleanup оценить отдельно TASK-A185. | [Feature/Api/ProductPriceStatusImportTest](../backend/tests/Feature/Api/ProductPriceStatusImportTest.php) |
| [Services\Retention\ContactRequestRetentionService::deleteTerminalRequests()](../backend/app/Services/Retention/ContactRequestRetentionService.php) | 50/7 | Сохранить: единый bounded batch dry-run/apply с legal-hold recheck, tombstone и evidence; selection/destruction/policy отделены. | [Feature/Retention/PersonalDataRetentionTest](../backend/tests/Feature/Retention/PersonalDataRetentionTest.php); [Integration/PostgresRetentionControlsTest](../backend/tests/Integration/PostgresRetentionControlsTest.php) |
| [Services\Retention\OrderRetentionService::expireDirectPii()](../backend/app/Services/Retention/OrderRetentionService.php) | 62/9 | Сохранить: единый dry-run/apply с повторной проверкой terminal anchor/hold, tombstone до destruction и evidence в одной транзакции; policy/selection/destruction отделены. | [Feature/Retention/OrderCustomerRetentionTest](../backend/tests/Feature/Retention/OrderCustomerRetentionTest.php); [Integration/PostgresRetentionControlsTest](../backend/tests/Integration/PostgresRetentionControlsTest.php) |
| [Services\Retention\RetentionTombstoneRecord::fromArray()](../backend/app/Services/Retention/RetentionTombstoneRecord.php) | 36/11 | Сохранить: короткая чистая проверка границы сериализации record; whitelist/UUID/required keyed fingerprint — единая форма данных. | [Feature/Retention/PersonalDataRetentionTest](../backend/tests/Feature/Retention/PersonalDataRetentionTest.php); [Integration/PostgresRetentionControlsTest](../backend/tests/Integration/PostgresRetentionControlsTest.php) |
| [Services\Retention\TombstoneReplayService::replay()](../backend/app/Services/Retention/TombstoneReplayService.php) | 47/8 | Сохранить: один bounded replay use case с policy, holds, dry-run и атомарным evidence; apply записи выделен. | [Feature/Retention/PersonalDataRetentionTest](../backend/tests/Feature/Retention/PersonalDataRetentionTest.php); [Integration/PostgresRetentionControlsTest](../backend/tests/Integration/PostgresRetentionControlsTest.php) |
| [Support\CatalogAttributeOptionValue::normalize()](../backend/app/Support/CatalogAttributeOptionValue.php) | 35/20 | Сохранить: один pure canonicalizer JSON-backed options с точными BigDecimal и ограничениями типа; guards защищают исторические значения. | [Feature/Api/PublicCatalogAttributeChoiceTest](../backend/tests/Feature/Api/PublicCatalogAttributeChoiceTest.php); [Feature/Api/PublicCatalogFilterOptionsTest](../backend/tests/Feature/Api/PublicCatalogFilterOptionsTest.php) |
| [Support\RichTextNodeValidator::children()](../backend/app/Support/RichTextNodeValidator.php) | 14/12 | Сохранить: короткая проверка child-shape одного rich-text узла, recursion/traversal принадлежат RichTextContent::node. | [Unit/Support/RichTextContentTest](../backend/tests/Unit/Support/RichTextContentTest.php) |

### Дельта методов

Из прежних 90 сигналов сохранились 76; перестали превышать пороги/заменены при разделении 14; появилось одно новое имя в отчёте. Новое имя не означает новый дефект: это в том числе вынесенные части прежнего кода.

Ушли из отчёта:

- `App\Http\Requests\Api\V1\PublicCatalogRequest::after()`.
- `App\Services\HomePageManagementService::update()`.
- `App\Services\ProductExportService::cellValue()`.
- `App\Services\ProductExportService::create()`.
- `App\Services\ProductGroupImportTemplateService::addValidations()`.
- `App\Services\ProductGroupManagementService::replaceComposition()`.
- `App\Services\ProductGroupWorkbookReader::read()`.
- `App\Services\ProductWorkbookReader::localizedHeaders()`.
- `App\Services\ProductWorkbookReader::read()`.
- `App\Support\AuditEventPresenter::details()`.
- `App\Support\AuditEventPresenter::value()`.
- `App\Support\RichTextContent::marks()`.
- `App\Support\RichTextContent::node()`.
- `App\Support\RichTextContent::safeLink()`.

Новые имена в отчёте:

- `App\Support\RichTextNodeValidator::children()`.

### Четыре специально назначенных участка

- `UpdateHomePageRequest::rules` (127/7): основной объём — декларативный Laravel validation contract. Два прохода копируют старые item-правила и делают required условным для partial update. Данные не сохраняются; content/header/footer/SEO принадлежат одному legacy write route. Оставить без отдельного rule-builder. Проверены оба write routes и отрицательные navigation/footer cases в HomePageManagement/NavigationSubmenus.

- `LegacyCollectionPreflight::scan` (78/31): один read-only operational report, уже отделённый от `LegacyCollectionMigrationService::apply`. Глобальная карта имён нужна, чтобы не принять первый вариант до обнаружения регистра/пробелов; карта осей запрещает cutover конфликтной группы. Сохранить границу класса. Риск — ограниченная матрица старых схем/осей/пробелов в тестах; TASK-A182 адресует покрытие, а не требует нового класса.

- `ProductGroupImportService::itemChanges` (37/27): большая CC вызвана явными type guards дискового/БД payload, integerList уже отделён. Метод только восстанавливает discriminated union, не читает каталог и не исполняет изменения. Сохранить узкий parser, но отдельно TASK-A183 определить отказ на повреждённый persisted план: текущие continue/return[] дают частичный/пустой список, после чего process может отметить item completed. Нормальный workbook путь формирует валидный план; повреждение не воспроизведено через обычный upload.

- `ProductImportRowMapper::localize` (41/27): одна адаптация localized строки к technical payload. SEO slug имеет приоритет при согласованном имени; иначе уникальное имя разрешается через ограниченный read query. Разрешение optional brand и обязательной category действительно отличается. Сохранить в mapper: splitting в generic resolver ради CC добавит скрытые параметры. Tests ProductImportTest проверяют roundtrip, смену имён, создание по SEO и неизвестный SKU; отдельного прямого branch coverage всех неоднозначностей нет.

### Оставшиеся риски и отдельные задачи

TASK-A181 (низкий, архитектура): вынести workflow `catalog:migrate-standalone-products` из Console command в application service. Команда сейчас напрямую меняет catalog rows и клонирует файлы, что противоречит направлению адаптер→use case в backend/AGENTS. Не менять production данные и не запускать apply. Перед переносом закрепить dry-run, duplicate apply/finalize, неполные/повторные axis tuples, поздний DB/file failure и cleanup; проверить SQLite+PostgreSQL.

TASK-A182 (низкий, тестовое покрытие): расширить матрицу `LegacyCollectionPreflight::scan` до `legacy_group_axis`, trim ambiguity, уже согласованной assignment и pre-schema ветки. Сейчас пять MigrateProductCollections тестов покрывают missing brand, non-string, case ambiguity, assignment conflict, idempotency/backup/actor, длинные имена, но отдельные ветви не названы/не изолированы. Критерий: read-only report причины/кандидатов и отсутствие любых mutations для каждого кейса. Разделять метод только при обнаруженном независимом шаге, не ради порога.

TASK-A183 (средний, persisted-plan integrity): определить контролируемый отказ group import при повреждённом payload; сейчас itemChanges молча отбрасывает части, process без проверки исходного количества помечает item completed. Проверить malformed container, неизвестный action, невалидные ID lists и mixed valid/invalid changes: либо полностью валидный workbook, либо ошибка без частичного apply/audit/счётчиков; retry/resume на PostgreSQL. Это риск corruption/version drift, не подтверждённый пользовательский upload exploit.

TASK-A184 (низкий, DRY): `ProductPriceStatusTemplateService::addBooleanValidation` повторяет общий `ExcelTemplateXml` ZIP/XML insertion. Целевой рефакторинг использует существующий helper, сохраняя B2:B5001, оба status листа, SpreadsheetML порядок, строки/leading zeros и cleanup. Проверка: сравнить XML до/после и импорт+error-report tests.

TASK-A185 (низкий, investigation): price/status reader использует прямой reader.close без `XlsxReaderCleanup`, в отличие от category/general/group readers. На этой ревизии утечка не воспроизведена; не объявлять дефектом. Сначала отдельный Windows test success/early throw/partial open с source rename/delete и собственным cache, затем минимальный fix при воспроизведении. Связано с известным TASK-A176 общего reader; TASK-A185 проверяет отдельный price/status reader и не утверждает наличие дефекта.

Ранее известные несовпадения не решаются здесь: TASK-A172 (legacy collection header), TASK-A173 (текст instructions), TASK-A175 (physical rows general), TASK-A176 (partial-open cache general), TASK-A171 (Composer audit).

### Сверка проверок

backend/AGENTS.md Definition of Done соответствует базовым workflow steps: validate/audit/Pint/architecture/PHPStan/tests. docs/CI.md дополнительно правильно описывает OpenAPI semantic+compatibility, два SQLite прогона, full feature PostgreSQL, PostgreSQL integration, Redis cache и отдельный Redis-worker job; это дополнение к релевантным сценариям AGENTS, а не противоречие. Workflow PHP8.3, установлен локально PHP8.3.1; Laravel13.43.0 и PHPUnit12.5.33 согласованы с lock. Для declarative rules проверена текущая FormRequest/validation реализация vendor Laravel; новые возможности framework не вводились.

Фактически запущены: `composer architecture` (pass), `composer validate --strict` (pass), целевые PHPUnit `ArchitectureGuardTest`, `MigrateProductCollectionsTest`, `HomePageManagementTest`, `NavigationSubmenusTest`, `ProductGroupImportTest`, `ProductImportTest` (128 tests / 898 assertions, pass, 25.7 sec, 84MB). Проверены новая+baseline AST-метрики и Controller150.

Ограничения: это read-only audit; runtime/test code не изменён. Целевые tests используют SQLite :memory: и синтетический input, не реальный worker/PostgreSQL/SMTP. Full PHPUnit, Pint, PHPStan, Composer audit, миграции и OpenAPI tooling в этой части аудита не запускались: существующее поведение не меняется. Наличие интеграционных тестов в таблице не является заявлением об их запуске. В ограниченном окружении Windows PHPUnit сначала не смог проверить доступность autoload; та же команда прошла после одобренного запуска вне sandbox.

## Admin

Проверены исходники Admin, потребители, существующие unit/E2E-сценарии, инструкции,
package scripts и workflow. Код и tracked-файлы не изменялись. Это ревью сложности
и границ, а не новый полный браузерный/визуальный прогон.

### Метрики и метод

TypeScript 6.0.3 AST для `.ts` и `@vue/compiler-sfc` установленной Vue 3.5.44
для `.vue`; длина функции — диапазон объявления–конца, включая вложенные функции;
размер блока — `descriptor.*.content.split('\n').length`, размер файла включает
завершающую пустую строку. Из-за последнего convention значения файла могут быть
на единицу больше `wc -l`. Полный список внешних фабрик приведён ниже; машинный JSON служил только локальным средством измерения.

Найдено 16 Vue-файлов >300 строк, 10 script-блоков >150 строк, 9 composables >200
строк и 86 функций >40 строк. Из 86 функций 68 — внешние `use*`-фабрики, объединяющие
реактивное состояние и короткие обработчики; считать их одним большим обработчиком
было бы неверно. Остальные 18 функций перечислены в приложении ниже.

### Явно запрошенные модули

| Файл | Всего / script / template / style | Решение, граница, риск и покрытие |
| --- | --- | --- |
| `features/pages/components/PageBodyEditor.vue` | 406 / 65 / 339 / 0 | Сохранить: декларативные шесть вариантов typed body-section, media делегированы `MediaImageEditor`, сетевых запросов нет. Локальные move/key/pending-хелперы короткие; разбиение каждой ветви сейчас добавит props/events без нового владельца состояния. `homeBannerBlocks.test.ts`, `pageBlocks.test.ts`, `homePageWorkspace.test.ts`, content E2E. |
| `features/pages/components/MiniCatalogEditor.vue` | 405 / 177 / 219 / 6 | Сохранить: одна редакторская сессия вкладок/карточек; picker уже вынесен. Единственная загрузка кратких данных отсутствующих product IDs через service имеет AbortController, cleanup watcher и retry. Ни raw HTTP, ни повторяющегося загрузчика; вынос composable только из-за 177 строк не обоснован. Риск: состояние кеша/удалённые товары и abort; текущие сценарии мини-каталога находятся в `content-blocks.spec.ts`. |
| `features/products/components/ProductEditor.vue` | 393 / 137 / 254 / 0 | Сохранить: композиция шагов и footer notes; все загрузки/сохранения у `useProductEditor` и специализированных hooks. `catalogComponents.test.ts`, `catalog.spec.ts`, product group/relation suites. |
| `features/attributes/components/AttributesWorkspace.vue` | 392 / 110 / 249 / 32 | Сохранить: URL выбранной группы, подключение `AttributesList`/form dialogs и responsive layout; нет API-вызовов. Структура списка и двух диалогов — один workspace. `attributesWorkspace.test.ts` (9), `attributesWorkspace.spec.ts`. |
| `features/attributes/composables/useAttributesWorkspace.ts` | 321 / фабрика 299; `load` 48 | Сохранить текущие границы: каталог и группы образуют один локальный workspace; формы вынесены, API у services. `load` сохраняет явную GET/PATCH revision merge и защиту старых GET. Тесты покрывают pending PATCH, rollback, PATCH вокруг GET, group delete + PATCH, pagination. Остаточный риск GET/DELETE — отдельно ниже. |

### Остальные крупные файлы

Каждый путь ниже относительно `frontend/admin/src/`. Формат Vue: всего/script/template/style.

| Файл | Размер | Решение |
| --- | --- | --- |
| `components/ui/UiDatePicker.vue` | 342/210/130/0 | Сохранить единый primitive: календарь, клавиатура и popover state одной даты. |
| `components/ui/UiDialog.vue` | 203/173/28/0 | Сохранить focus trap, close/scroll lock и lifecycle одной modal; общий жизненный цикл важнее формального деления. |
| `components/ui/UiInput.vue` | 278/235/42/0 | Сохранить единый primitive, money и phone делегированы чистым utils; caret/beforeinput связаны с DOM конкретного поля. |
| `components/ui/UiNotification.vue` | 189/161/26/0 | Сохранить dismiss/height animation одной notification; локальные DOM cleanup и media query. |
| `components/ui/UiPopover.vue` | 340/277/36/24 | Сохранить общий primitive: positioning/focus/portal/close принадлежат одной lifecycle. Не переносить domain logic сюда. |
| `components/ui/UiRichTextEditor.vue` | 351/180/117/51 | Сохранить TipTap adapter: computed controls — декларативные команды, не бизнес-процесс. |
| `components/ui/UiSelect.vue` | 354/236/116/0 | Сохранить один accessible select с общей selection/keyboard/portal lifecycle. |
| `features/contacts/components/ContactsWorkspace.vue` | 345/135/185/22 | Сохранить list/detail composition; действия, dictionaries, selection и list уже независимые hooks. |
| `features/dashboard/components/DashboardWorkspace.vue` | 286/160/124/0 | Сохранить: 49-строчный computed проецирует DTO в метрики двух вкладок; network у service/composable. |
| `features/media/components/MediaImageEditor.vue` | 302/129/117/53 | Сохранить: после TASK-A158 общий upload hook уже выделен, остаётся одна preview/control composition. |
| `features/orders/components/OrderDetails.vue` | 361/65/294/0 | Сохранить read-only представление заказа; большой template не смешивает HTTP/команды. |
| `features/orders/components/OrdersWorkspace.vue` | 363/140/198/22 | Сохранить composition списка/деталей/диалогов, mutations в специализированных hooks. |
| `features/pages/components/MiniCatalogProductPicker.vue` | 329/134/193/0 | Сохранить один поиск/выбор товаров, собственная dialog lifecycle; сеть через service, запрос отменяется. |
| `features/seo/components/SeoEditor.vue` | 320/113/205/0 | Сохранить композицию SEO form/media/AI panels, работа с данными у hook. |
| `features/seo/components/SeoRedirectsWorkspace.vue` | 315/104/209/0 | Сохранить list/dialog представление, state у hook. |
| `features/access-control/composables/useRolesWorkspace.ts` | 212 | Сохранить локальные выбор/поиск/форма одной роли, backend permissions не подменены slug-ами; формы небольшие. `rolesWorkspace.test.ts`, access E2E. |
| `features/employees/composables/useEmployeesWorkspace.ts` | 249 | CRUD/assignable-role guards пока связаны одним workspace; не дробить ради размера. Найден отдельный дефект загрузки списка, см. follow-up. |
| `features/notifications/composables/useAdminNotifications.ts` | 207 | Сохранить координацию одной header notification panel: counts/list общий reset auth/dispose; есть abort, уведомления об изменениях, сохранение страниц. `adminNotifications`, `headerNotifications`, `notificationCount` tests. |
| `features/products/composables/useProductEditor.ts` | 310 | Сохранить координацию editor session/steps; поля, фото, атрибуты, groups, relations уже отдельные hooks. No raw HTTP. |
| `features/products/composables/useProductImages.ts` | 249 | Сохранить один image aggregate: load/upload/delete/order/thumbnail связаны общей saving/session, file validation отдельно. |
| `features/products/composables/useProductList.ts` | 276 | Сохранить один paginated product list: paging делегирован shared hook, counts отдельному hook, selectors catalog hook. |
| `features/products/composables/useProductRelations.ts` | 292 | Сохранить relations aggregate с exact SKU search; request generation, synchronous invalidation и unmount cleanup существуют, tests `productRelationSearch.test.ts`. |
| `features/seo/composables/useSeoWorkspace.ts` | 266 | Сохранить list/detail/save/dirty координацию: list hook общий, detail/availability abort; тип и выбор проходят discard guard. `seoNavigation.test.ts`, SEO E2E. |

#### Служебная витрина UI-kit

`components/shared/UiKitShowcase.vue`: 1583/386/1195/0. Это отдельная техническая
витрина primitives с refs/fixture tables и их состояниями, не продуктовый экран,
не data loader и не новый runtime UI-kit. Ни одна TS-функция не превышает 40 строк.
Сохранить каталог в одном месте, а не раскладывать fixture rows на one-off components.
Проверки `uiKitShowcase.test.ts`, `actionTooltips.spec.ts`, approved palette/baselines.
Это обоснование текущей структуры, а не исключение порогов: при изменении витрины
пороги по-прежнему действуют. Остальные primitives выше оценены отдельно.

### Функции >40 строк, кроме внешних use*-фабрик

| Функция | Строк | Решение |
| --- | ---: | --- |
| `AdminStickyActions.update` | 41 | Единый геометрический snapshot и сохранение фокуса при переносе controls. |
| `tooltip.ts::mounted` | 198 | Одна closure с короткими show/hide/position/event handlers и общей dispose; длинна lifecycle assembly, handlers не длиннее порога. Сохранить; `tooltip.test.ts`, `fieldHelp.test.ts`, actionTooltips E2E. |
| `UiInput.handleInput` / `handleBeforeInput` | 42/43 | Связанные native input/caret/money/phone ветки; делегируют чистым форматтерам, не дублировать event adapters. |
| `UiNotification.dismiss` | 42 | Одна завершённая DOM-анимация с reduced-motion и cleanup; `notifications.test.ts`. |
| `UiRichTextEditor.controls computed` | 54 | Декларативный список команд; сохранить рядом с toolbar. |
| `useAppearance.save` | 76 | Одна операция сохранения секции: validation/submit/reconciliation независимых dirty секций. Чистые footer/navigation validation отдельно, service отдельно; сохранять явное merge поведение, tests appearanceCopyright/Logo/navigationAppearance. |
| `useAttributesWorkspace.load` | 48 | Явная GET/PATCH merge с revision guard, см. выше. |
| `auditPresentation.presentAuditLog` | 114 | Одна чистая проекция backend audit details/metadata в timeline; не бизнес-правило/HTTP, менять независимо от backend masking нельзя. `auditTimeline.test.ts`. |
| `BrandsWorkspace.changeCatalogMenu` | 44 | Локальный focus adapter disabled switch, API mutation делегирована catalog hook; abort listeners при уходе, tests `brandInlineMenu.test.ts`. |
| `useCategoryAssignments.submit` | 44 | Один atomic revision payload для двух списков + конфликт, нет второго validation owner. `categoryAssignments.test.ts`. |
| `DashboardWorkspace.analytics computed` | 49 | Чистая DTO→view проекция двух метрик; сохранить рядом с отображением. |
| `dashboardAnalytics.getDashboardAnalytics` | 55 | Один service adapter четырёх типизированных endpoint-вариантов + historical month mapping; consumer получает discriminated union. |
| `useEmployeesWorkspace.submit` | 50 | Явный порядок role diff→validation→save→own password logout; `employeeRoles.test.ts` и team access E2E. Сетевой слой отдельно. |
| `useAdminNotifications.refreshList` | 48 | Один abortable pagination retry при уменьшении last_page; прежние sections не должны перезаписать активную. |
| `useProductRelations.searchRelations` | 55 | Один request-versioned exact SKU lookup, stale/error/loading проверяются `productRelationSearch.test.ts`. |
| `useProfileEditor.submit` | 51 | Один update profile с текущим паролем и logout после смены; очистка секрета всегда в finally. |
| `apiError.decodeApiError` | 52 | Один defensively typed transport error adapter + abort propagation, shared caller contract; `adminHttp.test.ts`. |

Все остальные 68 превышений-функций — `use*` closures, по именам/диапазонам
перечисленные в таблице ниже. Состояние, computed и короткие локальные команды одного
workspace — одна публичная lifecycle. Само объединение коротких обработчиков в
замыкание не обосновывает дополнительный class/store/hook. Нет новых исключений
или ослабления порогов. Это review inventory, а не доказательство отсутствия всех
ошибок в перечисленных старых модулях.

### Follow-up: достижимая гонка загрузки сотрудников

Основной агент зарегистрировал это замечание как TASK-A178.

**Подтверждённый прежний дефект, средний приоритет.**
`features/employees/composables/useEmployeesWorkspace.ts::load` (97–110) не отменяет
старый запрос и не проверяет поколение. `EmployeesWorkspace.vue` (103,116)
позволяет одновременно submit search и менять status, эти controls не блокируются
`loading`. Старый успешный ответ перезаписывает список нового фильтра, старый отказ
может заменить новое состояние ошибкой; `finally` старого запроса гасит loading
нового.

Проверено выполнением реального TypeScript исходника через installed TypeScript
transpiler в памяти, с Vue и deferred service mock: `search='old'; load();
search='new'; load(); resolve(new:[id2]); resolve(old:[id1])` => query `new`,
displayed `[id1]`. Исходник не изменялся. UI-достижимость установлена по обработчикам,
полный браузерный repro не выполнялся.

Основной автор независимо повторил этот эксперимент на текущем исходнике,
подменив только сервисы/router/auth. Для повторения создать два управляемых
promise у `getEmployees`, вызвать `load` с A и B, завершить B, затем A и сверить
текущий фильтр со списком. Это локальное доказательство, не постоянный CI-тест;
регрессионный тест входит в TASK-A178.

**Границы будущей задачи:** только loading/list/error сотрудников и unmount lifecycle,
не права/ролевая модель/API. Сначала unit regression с обратным порядком success,
error, pending loading и dispose; затем minimal request generation/AbortController,
сохранить CRUD refresh и фильтры. Приёмка: исключительно текущий запрос меняет
list/error/loading, controls соответствуют показанным данным, быстрые изменения
поиска/статуса проходят Playwright с deferred mock и E2E прав доступа не ухудшены.

#### TASK-A180 — Остаточный риск каталога характеристик

На уровне composable возможна последовательность `load` GET → успешный DELETE →
старый GET: удалённая строка появляется вновь. Это воспроизведено тем же in-memory
методом (`afterDelete=[]; afterRefresh=[1]`). Но основной table UI скрыт при loading,
поэтому прямой пользовательский путь такой гонки этим экспериментом не доказан.
Не называть воспроизведённым UI-дефектом. Отдельная работа TASK-A180:
зафиксировать GET/DELETE interleavings в unit, установить реальный путь через
сохранение/диалоги; при достижимости инвалидировать старую загрузку и проверить
удаление группы (assignment не должен возвращаться), при недостижимости записать
обоснование без изменения поведения. Текущие PATCH/GET гарантии сохранить.

Проверка завершена в [TASK-A180](../tasks/DONE.md#task-a180--проверка-пересечения-загрузки-и-удаления-характеристик)
от 2026-12-30: оба порядка ответов закреплены unit-тестами; через текущие UI-вызовы
пересечение не достигается, что подтверждено production Playwright с управляемым
mock API. Runtime оставлен без изменений; вывод ограничен текущими точками вызова.

### Проверки и сверка документации

- `npm run lint` — PASS, exit 0, ESLint без warnings, включая `../shared`.
- `npm run test:unit -- --maxWorkers=2` — PASS, 77 файлов, 489 тестов.
- Установлены Vue 3.5.44, Vite 8.3.5, Vitest 4.1.12, TypeScript 6.0.3;
  package.json диапазоны и package-lock/install не менялись.
- CI Admin: npm ci → production audit → lint → format check → unit → TypeScript/Vite
  build → Compose production Chromium/axe; Windows workflow отдельно unit/build и
  approvedPalette/adminBaseline. Это совпадает с `docs/CI.md` и Admin AGENTS.
- Build script действительно включает `vue-tsc -b`; lint/format:check включают
  общий `frontend/shared`. Приложения не импортируют другой UI-kit.
- Нового рассогласования обязательных Admin проверок в документах не найдено.
- Не выполнялись новый build, format check, E2E, audit production dependencies,
  Laravel full-stack smoke и визуальная проверка: код/интерфейс не изменялся;
  этот отчёт не объявляет их пройденными. Известная dev Windows загрузка — A177,
  отдельный вопрос, не основание менять архитектуру MiniCatalog/ProductEditor.

### Полный перечень внешних use*-фабрик сверх 40 строк

Решение для всех строк: сохранить одно локальное реактивное замыкание; отдельные
обработчики и крупные модули рассмотрены выше. Для employees дефект исправляется в
TASK-A178; для attributes ограниченное исследование межоперационных гонок — TASK-A180.
Число строк фабрики включает её вложенные короткие методы и return API.

| Путь относительно `frontend/admin/src/` | Фабрика | Строк |
| --- | --- | ---: |
| `composables/useMonthlyStatistics.ts` | `useMonthlyStatistics` | 46 |
| `composables/usePaginatedCollection.ts` | `usePaginatedCollection` | 85 |
| `composables/useRecordActivity.ts` | `useRecordActivity` | 62 |
| `features/access-control/composables/usePermissionCatalogue.ts` | `usePermissionCatalogue` | 64 |
| `features/access-control/composables/useRolesWorkspace.ts` | `useRolesWorkspace` | 192 |
| `features/appearance/composables/useAppearance.ts` | `useAppearance` | 163 |
| `features/attribute-groups/composables/useAttributeGroupForm.ts` | `useAttributeGroupForm` | 72 |
| `features/attributes/composables/useAttributeForm.ts` | `useAttributeForm` | 88 |
| `features/attributes/composables/useAttributesWorkspace.ts` | `useAttributesWorkspace` | 299 |
| `features/audit-log/composables/useAuditLog.ts` | `useAuditLog` | 68 |
| `features/banners/composables/useBanners.ts` | `useBanners` | 94 |
| `features/brands/composables/useBrandCatalog.ts` | `useBrandCatalog` | 100 |
| `features/brands/composables/useBrandForm.ts` | `useBrandForm` | 78 |
| `features/categories/composables/useCategoriesWorkspace.ts` | `useCategoriesWorkspace` | 146 |
| `features/categories/composables/useCategoryAssignments.ts` | `useCategoryAssignments` | 163 |
| `features/categories/composables/useCategoryForm.ts` | `useCategoryForm` | 86 |
| `features/categories/composables/useCategoryNavigation.ts` | `useCategoryNavigation` | 85 |
| `features/categories/composables/useCategoryOverview.ts` | `useCategoryOverview` | 63 |
| `features/collections/composables/useCollectionAssignment.ts` | `useCollectionAssignment` | 150 |
| `features/collections/composables/useCollectionCatalog.ts` | `useCollectionCatalog` | 79 |
| `features/collections/composables/useCollectionForm.ts` | `useCollectionForm` | 80 |
| `features/contacts/composables/useContactActions.ts` | `useContactActions` | 94 |
| `features/contacts/composables/useContactDictionaries.ts` | `useContactDictionaries` | 133 |
| `features/contacts/composables/useContactSelection.ts` | `useContactSelection` | 73 |
| `features/contacts/composables/useContactsList.ts` | `useContactsList` | 80 |
| `features/contacts/composables/useContactsWorkspace.ts` | `useContactsWorkspace` | 98 |
| `features/dashboard/composables/useDashboardAnalytics.ts` | `useDashboardAnalytics` | 109 |
| `features/employees/composables/useEmployeesWorkspace.ts` | `useEmployeesWorkspace` | 224 |
| `features/homepage/composables/useHomePage.ts` | `useHomePage` | 109 |
| `features/media/composables/useInlineMediaUpload.ts` | `useInlineMediaUpload` | 95 |
| `features/media/composables/useMediaOptions.ts` | `useMediaOptions` | 173 |
| `features/media/composables/useMediaWorkspace.ts` | `useMediaWorkspace` | 140 |
| `features/notifications/composables/useAdminNotifications.ts` | `useAdminNotifications` | 182 |
| `features/orders/composables/useOrderAssignees.ts` | `useOrderAssignees` | 68 |
| `features/orders/composables/useOrderCommands.ts` | `useOrderCommands` | 157 |
| `features/orders/composables/useOrderDetails.ts` | `useOrderDetails` | 104 |
| `features/orders/composables/useOrderPayment.ts` | `useOrderPayment` | 79 |
| `features/orders/composables/useOrdersList.ts` | `useOrdersList` | 108 |
| `features/orders/composables/useOrdersWorkspace.ts` | `useOrdersWorkspace` | 73 |
| `features/pages/composables/usePageBlocks.ts` | `usePageBlocks` | 112 |
| `features/pages/composables/usePages.ts` | `usePages` | 128 |
| `features/pages/composables/usePagesWorkspace.ts` | `usePagesWorkspace` | 118 |
| `features/pages/composables/useSliderBlock.ts` | `useSliderBlock` | 174 |
| `features/products/composables/useFileImport.ts` | `useFileImport` | 141 |
| `features/products/composables/useProductAttributes.ts` | `useProductAttributes` | 146 |
| `features/products/composables/useProductCatalogOptions.ts` | `useProductCatalogOptions` | 53 |
| `features/products/composables/useProductEditor.ts` | `useProductEditor` | 288 |
| `features/products/composables/useProductExport.ts` | `useProductExport` | 76 |
| `features/products/composables/useProductFilterCounts.ts` | `useProductFilterCounts` | 64 |
| `features/products/composables/useProductForm.ts` | `useProductForm` | 130 |
| `features/products/composables/useProductGroupActions.ts` | `useProductGroupActions` | 138 |
| `features/products/composables/useProductGroupDraft.ts` | `useProductGroupDraft` | 169 |
| `features/products/composables/useProductGroups.ts` | `useProductGroups` | 58 |
| `features/products/composables/useProductGroupSearch.ts` | `useProductGroupSearch` | 122 |
| `features/products/composables/useProductImages.ts` | `useProductImages` | 237 |
| `features/products/composables/useProductImport.ts` | `useProductImport` | 139 |
| `features/products/composables/useProductList.ts` | `useProductList` | 245 |
| `features/products/composables/useProductRelations.ts` | `useProductRelations` | 267 |
| `features/products/composables/useProductSectionLoad.ts` | `useProductSectionLoad` | 41 |
| `features/profile/composables/useProfileEditor.ts` | `useProfileEditor` | 92 |
| `features/seo/composables/useSeoAiDrafts.ts` | `useSeoAiDrafts` | 48 |
| `features/seo/composables/useSeoRedirects.ts` | `useSeoRedirects` | 154 |
| `features/seo/composables/useSeoWorkspace.ts` | `useSeoWorkspace` | 217 |
| `features/settings/composables/useLegalDocuments.ts` | `useLegalDocuments` | 116 |
| `features/settings/composables/useSellerDetails.ts` | `useSellerDetails` | 69 |
| `features/settings/composables/useSettingsWorkspace.ts` | `useSettingsWorkspace` | 92 |
| `features/sliders/composables/useSliders.ts` | `useSliders` | 160 |
| `features/stores/composables/useStores.ts` | `useStores` | 155 |

## Client

Проверка 2026-12-29. Runtime, интерфейс, токены и thresholds не менялись.
Прочитаны Client AGENTS, CODE_QUALITY_REVIEW, ARCHITECTURE, CLIENT_UI_KIT
(каталог компонентов, motion, навигация, товар, актуальный реестр), CI/package scripts.

### Методика и границы

Vue SFC разобраны установленным `@vue/compiler-sfc`, script/template/style измерены
отдельно без строк открывающих/закрывающих тегов. Общая длина — физические строки
файла; TypeScript-функции — AST TypeScript 5.9.3 от объявления до конца тела.
Внешняя функция composable включает вложенные функции и поэтому сама может
превышать 40 строк без длинного отдельного обработчика. Вложенные `<template>`
учтены корректно парсером, не регулярным выражением.

Всего 9 Vue-компонентов превышают 300 строк и/или 150 строк script, 2 composable
превышают 200 строк. Ни одна route page `app/pages/**/*.vue` не превышает 150 строк.
Ниже разобраны все найденные превышения app, а не только три исходные цели.
Тестовые fixtures и генерируемые `.nuxt`/`.output` в runtime-метрики не включены.

### Компоненты: решения по всем превышениям

| Файл относительно `frontend/client/app/` | Всего | Script | Template | Styles | Решение и покрытие |
| --- | ---: | ---: | ---: | ---: | --- |
| `features/home/components/HomeHero.vue` | 632 | 172 | 123 | 329 | Сохранить: одна локальная карусель, countdown/progress, focus/pointer/visibility/motion управляют одним автоматом; отдельные функции короче 40 строк. HTTP нет, header geometry уже вынесена. 329 строк — responsive/motion-стили. Используется публичным и preview renderer. `preview.spec.ts:203` проверяет autoplay 6.5s, reduced motion и ручной выбор; `page-intro`, `image-performance`, `home-brand-carousel`, `header-measurements` проверяют заголовки/LCP/геометрию. Остаточный риск паузы и cleanup — отдельная рекомендация ниже. |
| `features/product/components/ProductPurchase.vue` | 486 | 83 | 125 | 272 | Сохранить: компактная секция покупки, quantity/error/UI-состояние; HTTP в cart service/composable, выбор вариантов в чистых `variantLabels`, деньги в shared formatter. Длинный файл образован разметкой и responsive-стилями, script ниже порога. `product-pages` покрывает quantity/null/unavailable, варианты, ссылки бренда/коллекции, ID товара и пять ширин; variant unit покрывает сырые значения, одинаковые подписи и SKU. |
| `components/shared/SiteNavigation.vue` | 393 | 157 | 93 | 135 | Сохранить: единая доступная disclosure-навигация desktop/drawer. `close/toggle/updatePosition/isCurrent` короткие; единые openIndex, Escape/focus, native popover и геометрия связаны. API загрузки нет. Общая разметка исключает два конкурирующих меню; 135 строк — состояния вариантов. `navigation-submenus`, `navigation-submenu-motion`, `header-menu-placement` проверяют query-current, inert/aria, закрытие/возврат фокуса, short viewport, пять ширин и motion. |
| `components/shared/SiteHeader.vue` | 550 | 61 | 224 | 257 | Сохранить как shell-композицию: панели/фокус вынесены в `useSiteHeaderPanels`, измерения в `useSiteHeaderMeasurements`; разметка шапки и search/menu states, стили остаются рядом. `header-panels`, `header-measurements` и unit измерений покрывают независимость geometry и панелей. |
| `components/ui/UiSelect.vue` | 351 | 208 | 57 | 78 | Сохранить: один недоменный combobox и lifecycle native popover. `onKeydown` 69 строк — явная таблица keyboard-переходов, typeahead/commit/cancel используют одно active/open/search. Вынос отдельных key ветвей сам по себе рассеивает автомат. `ui-select.spec.ts` проверяет keyboard exploration/cancel/commit, non-Latin typeahead, mobile dialog, Escape, пять ширин, motion, axe. При расширении keyboard API повторить оценку, новых классов сейчас не требуется. |
| `features/catalog/components/CatalogPageBody.vue` | 521 | 120 | 219 | 174 | Сохранить композицию каталога: загрузка, applied/draft state, SEO, listing, context и sticky geometry уже в composables; script связывает интерфейсы. Разделение 219 строк шаблона без самостоятельной ответственности даст prop forwarding. Каталог E2E покрывает scopes, mobile Apply/cancel, bad sort recovery, URL/history, delayed responses. |
| `features/checkout/components/CheckoutPage.vue` | 364 | 107 | 181 | 68 | Сохранить: один пошаговый checkout с локальными ПДн; `advance` 44 строки явно удерживает attempt body/key, navigation guard, ошибки и очистку контактов вокруг одной отправки. HTTP и error mapping в orders service, cart state отдельно; sections/summary/consent уже компоненты. `checkout.spec.ts` покрывает consent, ambiguous response/reused key, pending navigation, unavailable items, focus и responsive. |
| `features/product/components/ProductCard.vue` | 339 | 32 | 80 | 221 | Сохранить общий доменный grid/row primitive: один продукт и единые действия/признаки, объём в стилях вариантов. Потребители каталог/рекомендации/сопутствующие. `catalog-card-standard`, `product-pages`, `product-group-roles` защищают общий контракт и ID покупки. |
| `features/product/components/ProductGallery.vue` | 316 | 42 | 102 | 166 | Сохранить галерею: локальное выбранное фото/modal, изображения и thumbnail markup, responsive. HTTP/DTO resolution вне компонента. `product-pages` проверяет изображения, badge, modal controls и пять ширин. |

### Composables и функции: все найденные превышения

| Объект | Строки | Решение / риск / проверка |
| --- | ---: | --- |
| `features/cart/composables/useCart.ts` / `useCart` | файл 273 / функция 251 | Сохранить единый сериализованный сценарий корзины: `busy`, restore promise, token, items и checkout согласованы в одном facade; короткие операции отдельно. Транспорт cart/orders уже отдельно. `pendingRestores` — WeakMap по NuxtApp, refs не объявлены на уровне модуля; token null на SSR, чтение storage client-only. `cart.spec.ts` и `checkout.spec.ts` проверяют restore/create/retry/quantities/idempotency. Исторический localStorage token рассматривается в TASK-A134, совместимый GET/create в TASK-A102; не создавать дублирующих задач и не менять хранение под видом метрики. |
| `features/catalog/composables/useCatalogSeo.ts` / `useCatalogSeo` / computed structuredData | файл 204 / 166 / 45 | Сохранить: одна декларативная SEO-проекция catalog/brand/category/collection, canonical/robots и JSON-LD согласуются вместе. Часть длины — object literals; простые JSON-ответы не оборачивать в новые классы. `catalog-structured-data`, `catalog`, `category-pages`, `brand-pages`, `collection-pages` покрывают SSR и client transitions, error/noindex/canonical и listing order. |
| `composables/useSiteHeaderMeasurements.ts::useSiteHeaderMeasurements` | 64 | Сохранить lifecycle геометрии: refs, две измеряющие функции, подписки и cleanup одного observer. `header-measurements.test.mjs` тестирует SSR defaults, независимые запросы, late refs/remount и ровно один набор подписок; browser `header-measurements.spec.ts`. |
| `composables/useSiteHeaderPanels.ts::useSiteHeaderPanels` | 163 | Сохранить локальный автомат переходов меню/поиска/корзины, focus trap и transition completion; отдельные handlers короткие, composable <200. `header-panels`, `header-navigation`, `overlay-motion`, `ui-kit` покрывают реальную shared-шапку. |
| `features/catalog/composables/useBrandAlphabetMenu.ts::useBrandAlphabetMenu` | 151 | Сохранить одну disclosure-панель алфавита, positioning, hover/focus/keyboard/cleanup. Чистая группировка отдельно; `catalog-brand-menu.spec.ts` покрывает наведение, клавиатуру, размеры, motion и группировку. |
| `features/catalog/composables/useCatalog.ts::useCatalog` | 158 | Сохранить orchestration URL/applied query/draft и SSR useAsyncData; draft choices вынесены. HTTP только service; нет длинного standalone обработчика. `catalog`/`catalog-auto-filters`/`catalog-mobile-draft`/`catalog-workspace` E2E и `catalog-filter-query.test.mjs` покрывают URL/history/errors/reset. |
| `features/catalog/composables/useCatalogAppliedFilters.ts::useCatalogAppliedFilters` | 47 | Сохранить один computed список chips: чистый parsing/labels уже вынесен; остальные строки — простое сопоставление query/metadata. Unit `catalog-filter-query` и `catalog-workspace` E2E. |
| `features/catalog/composables/useCatalogDraftFilters.ts::useCatalogDraftFilters` | 104 | Сохранить один запрос вариантов editable scope, AbortController и scope guard, отдельный applied listing. `catalog-mobile-draft`/`catalog-sticky-categories` проверяют stale response, Apply/cancel/retry. |
| `features/catalog/composables/useCatalogFilterApply.ts::useCatalogFilterApply` | 55 | Сохранить один debounce/submit/reset lifecycle desktop auto-apply; отмена route/resize/unmount явная. `catalog-auto-filters` и `catalog-filter-controls` проверяют valid/invalid price и mobile draft. |
| `features/catalog/composables/useCatalogListing.ts::useCatalogListing` | 87 | Сохранить проекцию applied listing/error/loading/more status; загрузка More отдельно. `catalog-workspace`, `catalog-load-more` E2E. |
| `features/catalog/composables/useCatalogLoadMore.ts::useCatalogLoadMore` | 84 | Сохранить один отменяемый More request с dedupe и pagination. Локальные scope/key, AbortController и controller identity исключают старое finally; `catalog-load-more` покрывает ошибки/повтор, изменение scopes, SSR и back navigation. |
| `features/catalog/composables/useCatalogPageContext.ts::useCatalogPageContext` | 90 | Сохранить набор computed navigation/scopes/chips одной страницы; нет I/O или записи. `catalog-workspace`, `category-pages`, `brand-pages`, `collection-pages`. |
| `features/catalog/composables/useCatalogPriceRange.ts::useCatalogPriceRange` | 64 | Сохранить min/max slider projection и цены для UI, exact text validation отдельно. Unsafe bounds отключают slider; серверная проверка авторитетна. `catalog-filter-controls`, `catalog-prices.test.mjs`. |
| `features/catalog/composables/useStickyCatalogNavigation.ts::useStickyCatalogNavigation` | 64 | Сохранить geometry/resize/cleanup одной sticky строки; `catalog-sticky-categories`, `header-measurements` проверяют реальные размеры и клавиатуру. |
| `features/catalog/services/catalog.ts::fetchStandaloneCatalog` | 43 | Сохранить один HTTP read + DTO mapping (active SEO, defaults, product images); service boundary соблюдён. `catalog` и listing/scoped E2E. |
| `features/catalog/utils/brandAlphabet.ts::groupBrands` | 42 | Сохранить чистую группировку: Unicode normalizing/0–9/Latin/РУС, stable sorting и ordered result; `catalog-brand-menu` E2E. |
| `features/checkout/components/CheckoutPage.vue::advance` | 44 | См. решение по компоненту: одна идемпотентная попытка заказа, cleanup и observable UI states. |
| `features/checkout/services/orders.ts::createGuestOrder` | 51 | Сохранить одну HTTP-команду и safe mapping отказов; generic fetch failure не раскрывает token/ПДн. Заголовки/key/timeout/422 fields находятся у transport boundary. `checkout` ambiguous/retry/pending/unavailable scenarios. |
| `features/preview/composables/useDraftPreview.ts::useDraftPreview` | 73 | Сохранить отдельный browser-only access refresh, generation invalidation, visibility/pagehide cleanup. ПДн/черновик не попадают в useState/SSR. `preview` E2E. |
| `features/product/services/products.ts::fetchProduct` | 49 | Сохранить единый HTTP read + mapping SEO/media/related/group variants; нет бизнес-записи. `product-pages`, `product-collections`, `catalog-structured-data` E2E. |
| `features/product/utils/productStructuredData.ts::productStructuredData` | 64 | Сохранить декларативные Product/Breadcrumb JSON-LD, no-price offer omission и image ordering. `catalog-structured-data.spec.ts` проверяет SSR цены/единицы/наличие/escaping. |
| `features/product/utils/variantLabels.ts::groupVariantChoices` / `groupVariantLabels` | 74 / 41 | Сохранить чистые алгоритмы независимых осей/дубликатов, отдельно от Vue/HTTP. Unit `product-variant-choices.test.mjs`, `product-variant-labels.test.mjs` покрывают сохранение других raw axes, paused current product, одинаковые display labels и SKU disambiguation. |
| `services/contentBlocks.ts::mapContentBlock` | 56 | Сохранить typed discriminated-union dispatch; самостоятельные блоки уже mappers, switch лишь сохраняет соответствие type/data. `content-pages`, `page-intro`, `preview` E2E. |
| `services/siteAppearance.ts::mapSiteAppearance` | 41 | Сохранить декларативный mapper навигации/footer/contact/media; HTTP отдельно, общий public/preview контракт. `navigation-submenus`, `footer-links`, `menu-contacts`, `preview` E2E. |
| `utils/formattedText.ts::renderFormattedText` | 49 | Сохранить renderer с allowlist узлов/атрибутов, ссылок и marks, ограничением глубины и числа дочерних узлов каждого элемента, Vue h вместо raw HTML. `content-pages` E2E проверяют форматирование, ссылки и SSR/preview; отдельное негативное покрытие всех границ renderer не подтверждено. |
| `components/ui/UiSelect.vue::onKeydown` | 69 | См. решение по UiSelect: единый keyboard state machine, варианты и ошибки покрыты browser test. |

Упоминание теста означает чтение существующего сценария, а не новый прогон E2E.

### TASK-A179: HomeHero countdown lifecycle

Завершена 2026-12-29: добавлены 13 компонентных и три браузерных теста,
production-код сохранён. [Проверки и независимое ревью](../tasks/DONE.md#task-a179--проверка-пауз-и-жизненного-цикла-слайдера-главной).
Ниже сохранена исходная формулировка замечания.

Отдельная задача TASK-A179, средний приоритет: закрепить детерминированными тестами
pause/resume и cleanup главного слайдера. Это пробел покрытия, не воспроизведённый
runtime-дефект и не основание автоматически выносить timer в новый composable.

`HomeHero.vue:60–171` владеет timeout/rAF, pointer/focus/visibility и motion query.
Существующий `preview.spec.ts:203` проверяет autoplay после 6600 ms, reduced motion
после reload и ручной выбор, но не проверяет остаток countdown при паузе,
переключение media query без reload, уменьшение slides и освобождение подписок
после unmount. Другие hero-тесты в основном защищают картинку, заголовок и размеры.

Проверяемый результат отдельной задачи: управляемые часы и rAF показывают сохранение
оставшегося интервала при pointer/focus/hidden-tab паузе, reset при manual selection,
остановку при одном/нуле slides и reduced motion, возобновление без двойных timeout,
cleanup/remount без лишних listeners/rAF. Сохранить SSR LCP/heading, публичный/preview
renderer, keyboard и approved motion/tokens; при реализации изменения UI пройти оба
Guard. Runtime refactor допустим только после воспроизведения нужного дефекта.

### UI-kit и направления зависимостей

Client не имеет отдельной большой runtime-страницы `/ui-kit`: `e2e/ui-kit.spec.ts`
проверяет реальные общие primitives и шапку на `/about`. В `app/pages` такой страницы
нет. Поэтому не смешивать размер Admin showcase с runtime-компонентами Client.
Общий каталог Client — `docs/CLIENT_UI_KIT.md`; `UiSelect` разобран отдельно выше.
Seller и Client UI-kit сохраняются независимыми. Shared formatter не зависит от
Vue/Nuxt/DOM. В трёх исходных целях нет raw `$fetch`/API URL, а UI-состояние и
DOM lifecycle не требуется выносить только из-за общего размера SFC.

### Сверка CI, версии и выполненные проверки

Локально установлены Nuxt 4.6.4, Vue 3.5.44, TypeScript 5.9.3,
Playwright 1.62.1. Major Nuxt соответствует Client AGENTS. Сверены официальные
[Nuxt 4 Data Fetching](https://nuxt.com/docs/4.x/getting-started/data-fetching)
и [State Management](https://nuxt.com/docs/4.x/getting-started/state-management):
SSR reads через useAsyncData, event writes через service/$fetch, mutable request
state внутри lifecycle/useState, а не module ref; текущие catalog/cart/preview
границы этому соответствуют.

`package.json`, `.github/workflows/ci.yml` job Client и `docs/CI.md` согласованы:
Node 24.19.0 в CI; install, production npm audit, Prettier, Nuxt typecheck,
unit, SSR build, Chromium production E2E и failed evidence. Отдельного ESLint
или complexity/duplication gate Client сейчас нет; это не заявляется как пройденный
gate. Развитие автоматических checks уже TASK-A169. В `package.json` есть script
`typecheck`; CI `npm exec nuxi typecheck` вызывает установленный Nuxt toolchain.

Выполнены только подходящие к read-only аудиту проверки:

- `npm run test:unit` — 24/24 passed, 0 skipped.
- `npm run format:check` — passed, включая `../shared/**/*.ts`.
- SFC/TS AST inventory всего `app` и чтение потребителей/существенных тестов.

Не выполнялись повторно SSR build, typecheck, E2E, audit dependencies и реальный
Laravel/устройства: runtime не менялся, они не нужны для изменения документации;
существование покрытия не доказывает его текущий pass. TASK-A174 reduced-motion
accordion остаётся отдельной прежней проблемой и не маскируется этим аудитом.

## Сводка проверок и вердикт

| Проверка | Фактический результат |
| --- | --- |
| Backend `composer architecture` | PASS; 77 методов, 0 блокирующих нарушений, 0 исключений, 0 классов выше порога. |
| Backend `composer validate --strict` | PASS. |
| Целевые Backend PHPUnit | PASS: 128 тестов, 898 assertions; PHP 8.3.1, SQLite в памяти. |
| Admin ESLint | PASS; без warnings, включая shared. |
| Admin Vitest | PASS: 489 тестов, 77 файлов. |
| Client unit | PASS: 24 теста, без пропусков. |
| Client Prettier | PASS, включая shared. |
| Проверка исходников с управляемыми зависимостями | Основной автор повторил race сотрудников и composable-only GET/DELETE характеристик; декодер group plan дал 1→0 и 2→1 изменений. |
| Ссылки и tracked artifacts | Полная проверка сохраняет пять прежних ошибок TASK-A170; сравнение с HEAD и отдельная проверка нового отчёта не выявили новых ошибок. |

Для Backend использован неизменённый анализатор из рабочей ревизии для обоих
деревьев `app`, восстановленных из Git. Для Frontend длина замыканий `use*`
учитывается отдельно от длины вложенных обработчиков; большая фабрика не
объявляется нарушением только за объединение lifecycle одного сценария.

TASK-A167 выполнена как повторное ревью: все сигналы получили решение,
проверки приложений сопоставлены с workflow, актуальное описание Client unit/lint
уточнено в [CI.md](CI.md). Оставшаяся работа записана в TASK-A178–A185 в
[TODO.md](../tasks/TODO.md). Ранее известные TASK-A169–A177, а также TASK-A102,
TASK-A127 и TASK-A134 не закрываются этим отчётом.

Блокирующих замечаний к документальным изменениям после независимой проверки
не осталось. Runtime и интерфейс не менялись; повторные production builds,
typecheck, полные backend suites, PostgreSQL/Redis worker, Composer/npm audit,
миграции, OpenAPI tooling, E2E и проверка устройств в этой задаче не запускались.
Прочитанные browser/integration tests являются свидетельством существующего
покрытия, а не утверждением о новом успешном прогоне. Это не допуск к deployment.
