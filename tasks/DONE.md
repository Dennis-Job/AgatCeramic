# Завершённые работы

<a id="done"></a>

Здесь собраны результаты завершённых работ и исходные планы, полезные для восстановления
истории. Записи по датам идут от новых к старым. Работы по этапам перечислены по номеру задачи.
Тематические группы сохраняют порядок исходных записей.

Текущая работа указана в [IN_PROGRESS.md](IN_PROGRESS.md). Запланированные задачи перечислены в
[TODO.md](TODO.md).

Подробная история хранится в Git. Долгосрочные решения описаны в [ADR](../docs/DECISIONS.md).
Актуальные возможности отражены в [текущем состоянии](../docs/CURRENT_STATE.md). Порядок
эксплуатации и восстановления описан в [документации](../docs/). Исторические отчёты отражают
результаты на дату проверки. Для текущих количественных метрик используются актуальные проверки.

- [Последние датированные работы](#декабрь-2026)
- [Результаты по этапам](#результаты-по-этапам)
- [Поддерживаемость и производительность](#поддерживаемость-и-производительность)

## Декабрь 2026

### TASK-A163 — Управление выдачей и мобильными фильтрами каталога

- **Дата завершения.** 2026-12-28.
- **Исходный план.** Отделить в `CatalogPageBody` контекст категории, бренда и коллекции,
  управление мобильным черновиком и состояния выдачи. Переиспользовать
  `useCatalogDraftFilters`, `useCatalogLoadMore` и `useCatalogSeo`; разграничить проверку
  цен и отложенное применение в `CatalogFilterForm` с lifecycle cleanup.
- **Результат.** `useCatalogWorkspace` согласует открытие/отмену/применение мобильного
  черновика и сортировку через существующий `useCatalog`, который продолжает использовать
  `useCatalogDraftFilters`. `useCatalogPageContext` определяет контекст страницы, навигацию,
  chips и пустую область. `useCatalogListing` отвечает за предыдущую выдачу при обновлении,
  загрузку/ошибку, SSR-статус и подгрузку/фокус через `useCatalogLoadMore`. `useCatalogSeo`
  сохранён. Диапазон цены выделен в `useCatalogPriceRange`, точная decimal-проверка —
  в `catalogPrices`, debounce/submit/reset и очистка таймера/подписки — в `useCatalogFilterApply`.
  Разметка и CSS обоих компонентов идентичны исходной версии после нормализации LF;
  URL, API, SEO, защищённый preview и схема БД не менялись.
- **Проверки.** До новой сборки 13 сценариев на существующем production output:
  `catalog-auto-filters`, `catalog-mobile-draft` и четыре новых `catalog-workspace`.
  На итоговой версии прошли Nuxt typecheck, полный format:check, 19 unit-тестов,
  production build, отдельный Prettier новых тестов и git diff --check.
  Production Chromium: 100/100 сценариев в 12 файлах каталога, автофильтров,
  мобильного черновика, подгрузки, URL, SEO/JSON-LD, брендов, категорий, коллекций и preview.
  Проверены SSR/гидратация, первое открытие/обновление, история, медленная сеть,
  отмена устаревших запросов/таймеров при route/resize/unmount, пустая выдача,
  ошибки/retry, Apply/cancel/reopen, клавиатура и возврат фокуса.
- **Ревью качества.** Независимый Code Quality Guard: блокирующих замечаний нет.
  Пороги разобраны: `CatalogPageBody` остаётся композицией существующих разметки и CSS;
  setup сокращён до 120 строк, `CatalogFilterForm` — до 39 строк. Новые composables
  короче 200 строк; длинные функции собирают связанное реактивное состояние и подписки,
  дополнительное дробление ради метрик не требуется. Поведение подтверждено итоговыми тестами.
- **UI Design Guard.** Независимое ревью пройдено без блокирующих замечаний.
  Проверены скриншоты каталога/панели и бренда на 320, 640, 768, 1024 и 1280 px,
  категорий/коллекций/preview на 320/1280 px, загрузка, ошибка, восстановление,
  подгрузка и hover. Сохранены общие controls, утверждённые цвета, motion и фокус.
- **Ограничения.** Проверен Chromium с mock API; реальный Laravel, устройства и другие
  браузеры отдельно не проверялись. Отдельного lint-скрипта в Client нет.
  Проверка документации не проходит из-за пяти прежних ссылок из
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах):
  тот же список подтверждён с подстановкой исходных Markdown из Git HEAD.
  Известный контраст `.image-empty` описан в UI-kit; утверждённая палитра не менялась.
- **Файлы.** [CatalogPageBody](../frontend/client/app/features/catalog/components/CatalogPageBody.vue),
  [CatalogFilterForm](../frontend/client/app/features/catalog/components/CatalogFilterForm.vue),
  [composables каталога](../frontend/client/app/features/catalog/composables)
  (`useCatalogWorkspace`, `useCatalogPageContext`, `useCatalogListing`, `useCatalogPriceRange`,
  `useCatalogFilterApply`), [проверка цен](../frontend/client/app/features/catalog/utils/catalogPrices.ts),
  [unit-тесты цен](../frontend/client/e2e/catalog-prices.test.mjs),
  [регрессии workspace](../frontend/client/e2e/catalog-workspace.spec.ts),
  [UI-kit](../docs/CLIENT_UI_KIT.md), журналы TODO/IN_PROGRESS/DONE.

### TASK-A162 — Единый разбор и запись фильтров характеристик в URL

- **Дата завершения.** 2026-12-28.
- **Исходный план.** Выделить чистые типизированные функции из `draftFrom`, `apply`,
  `remove` в `useCatalog` и повторного разбора в `useCatalogAppliedFilters`.
  Разделить разбор значений и получение подписей из справочника; неверную исходную
  ссылку передавать серверу без молчаливого исправления.
- **Результат.** `catalogFilterQuery` отвечает за типизированный разбор характеристик,
  преобразования URL ↔ черновик, очистку пустых полей при применении и удаление фильтра.
  `catalogAttributeLabels` отдельно получает подписи вариантов, boolean, диапазонов
  с единицами и текста из разобранных значений и метаданных. Оба composables используют
  общий разбор; `useCatalog` сохраняет загрузку, синхронизацию и навигацию.
  Исходный query не переписывается для запроса API. Сохранены точные строковые
  значения, нули, даты, legacy text/min/max, удаление одной/последней характеристики,
  `in_stock=0` при удалении фильтров, сортировка, сброс страницы и история.
  При Apply выключенное наличие по-прежнему записывается отсутствием параметра:
  `0` и отсутствие равнозначны по контракту. Разметка, стили, API и миграции не менялись.
- **Проверки.** До выделения функций прошла production-сборка исходной версии;
  четыре новых Playwright-сценария получили `ok` на ней, но sandbox runner завис
  при завершении серверов. Итоговые прогоны вне sandbox завершились штатно:
  29 сценариев фильтров и 41 сценарий каталога/брендов, всего 70 passed.
  Проверены SSR, гидратация, неверные ссылки и восстановление, сохранение исходного
  JSON в клиентском запросе, desktop auto/mobile draft, клавиатура, история,
  состояния и axe, ширины 320/640/768/1024/1280 px. Прошли 16 unit-тестов
  (девять новых), Nuxt typecheck, production build, полный Client Prettier check
  и отдельный Prettier check новых тестов; `git diff --check`. Отдельного lint-скрипта
  у Client нет. Применение Nuxt `useRoute`/`navigateTo` сверено с официальной
  документацией установленной major-версии 4.
- **Code Quality Guard.** Независимое ревью принято без блокирующих замечаний;
  ревьюер проверил потребителей и backend validation, отдельно выполнил девять
  новых unit-тестов. Новые чистые функции не превышают 40 строк; оба composables
  меньше 200 строк. Внешние функции composables длиннее 40 строк оставлены как
  связанная реактивная оркестрация и существующий mapping остальных chips;
  механическое дальнейшее дробление не улучшает распределение ответственности.
- **UI Design Guard.** Независимое ревью принято без блокирующих замечаний по
  исходникам, тестам, логу и десяти свежим снимкам форм на пяти ширинах.
  Сохранены shared controls, tokens и взаимодействия. Часть element screenshots
  обрезана, поэтому адаптивность дополнительно подтверждена автоматическими
  проверками отсутствия overflow. Сохранено прежнее axe-исключение контраста `.image-empty`.
- **Ограничения.** Проверена production-витрина с mock API и синтетическими данными;
  реальный Laravel/БД, отдельный preview и полный Client E2E suite не запускались.
  Repository hygiene на итоговой версии и при подстановке исходных Markdown из `HEAD`
  сообщает одни и те же пять прежних ошибок ссылок из
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах);
  новых ошибок ссылок нет.
- **Файлы.** [Преобразования query](../frontend/client/app/features/catalog/utils/catalogFilterQuery.ts),
  [подписи характеристик](../frontend/client/app/features/catalog/utils/catalogAttributeLabels.ts),
  [useCatalog](../frontend/client/app/features/catalog/composables/useCatalog.ts),
  [useCatalogAppliedFilters](../frontend/client/app/features/catalog/composables/useCatalogAppliedFilters.ts),
  [unit-тесты](../frontend/client/e2e/catalog-filter-query.test.mjs),
  [Playwright](../frontend/client/e2e/catalog-filter-url.spec.ts),
  [архитектура Client](../docs/ARCHITECTURE.md#4-client).

### TASK-A161 — Поиск и редактирование групп вариантов в Admin

- **Дата завершения.** 2026-12-28.
- **Исходный план.** Отделить поиск групп и товаров от состава черновика, ролей
  характеристик, сохранения и расформирования; сохранить отмену применения старых
  ответов и обновление родительской карточки.
- **Результат.** Фасад `useProductGroups` координирует `useProductGroupSearch`,
  `useProductGroupDraft` и `useProductGroupActions`. Сохранены debounce, поиск
  с учётом категории/бренда, отмеченные участники, проверка членства, совместимость
  копирования, роли характеристик и обновление карточки/списка после команд.
  Сброс и размонтирование инвалидируют поиск, выбор, сохранение и удаление:
  старые ответы не меняют новую карточку, ошибки, busy и родительские callbacks.
  Сохранены черновик при конфликте, повтор после ошибки, защита от повторной
  отправки и подтверждение расформирования. Разметка, стили и сервисный API сохранены.
- **Проверки.** До изменения прошли четыре существующих теста ролей. Новый файл
  содержит 21 тест фасада; изолированный запуск на исходном `HEAD` воспроизвёл
  шесть дефектов старых ответов поиска, сохранения и удаления (15 успешных тестов).
  Итоговый `npm run check` прошёл: ESLint, Prettier, 486 unit-тестов в 76 файлах,
  TypeScript и Vite production build. В Chromium прошли 29 выбранных сценариев
  `productGroupRoles`, `productEditorLoading` и `catalog`: поиск/выбор группы,
  повтор загрузки, старые ответы, роли, копирование и обновлённое членство после
  удаления, клавиатура, Escape, возврат фокуса, axe и ширины 320/640/768/1024/1280 px.
- **Code Quality Guard.** Независимое ревью принято без блокирующих замечаний;
  ревьюер самостоятельно выполнил 25 целевых тестов. Все composables ниже
  200 строк, внутренние обработчики не превышают 40 строк. Внешние setup-функции
  длиннее 40 строк сохранены как связанные декларации состояния, замыкания и
  явный интерфейс; дальнейшее дробление не улучшает распределение ответственности.
- **UI Design Guard.** Независимое ревью принято по исходникам и свежим снимкам
  на пяти обязательных ширинах. Палитра, shared controls, роли, focus ring,
  переносы и адаптивная композиция сохранены, видимого overflow нет. Интерактивность
  и axe подтверждены основным прогоном и просмотром тестов; ревьюер отдельно
  интерактивный прогон не выполнял.
- **Ограничения.** Production SPA проверена с mock API и синтетическими данными;
  реальный Laravel, БД, внешний стенд и полный E2E suite не запускались.
  В sandbox сценарии выполнялись, но завершение preview зависало; отдельный preview
  оказался недоступен браузеру. Итоговый прогон вне sandbox завершился успешно
  (29 passed). Отмена ограничена применением ответа: начатая серверная запись
  может завершиться. Миграции и OpenAPI не менялись. Repository hygiene сохраняет
  пять прежних ошибок ссылок из [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Изолированный `git archive HEAD` подтвердил их и ещё четыре прежние ссылки
  на локальные артефакты, отсутствующие в архиве. Новых ошибок ссылок нет;
  `git diff --check` прошёл.
- **Файлы.** [Фасад](../frontend/admin/src/features/products/composables/useProductGroups.ts),
  [поиск](../frontend/admin/src/features/products/composables/useProductGroupSearch.ts),
  [черновик](../frontend/admin/src/features/products/composables/useProductGroupDraft.ts),
  [команды](../frontend/admin/src/features/products/composables/useProductGroupActions.ts),
  [тесты](../frontend/admin/tests/productGroups.test.ts),
  [архитектура](../docs/ARCHITECTURE.md#группы-вариантов-в-редакторе-товара-admin).

### TASK-A160 — Список, карточка и действия по обращениям

- **Дата завершения.** 2026-12-28.
- **Исходный план.** Разделить фильтры, список и счётчики, загрузку выбранного
  обращения и команды статуса, назначения и комментария, сохранив единый интерфейс.
- **Результат.** Фасад `useContactsWorkspace` координирует `useContactsList`,
  `useContactSelection`, `useContactDictionaries` и `useContactActions`.
  Список сохраняет актуальные фильтры и страницу при обновлении после команды;
  счётчики остаются глобальными. Карточка публикуется вместе с историей и комментариями;
  ошибка обновления сохраняет последний полный снимок и черновик. Общая блокировка
  защищает от повторных и перекрёстных команд. Ответ прежнего выбора не изменяет
  текущую карточку, ошибку, busy или черновик. Сохранённый комментарий после ошибки
  чтения страницы не отправляется повторно. Одновременные инициализации объединены,
  после завершения доступен повтор. Завершение scope запрещает публикацию справочников
  и продолжение инициализации. Разметка, стили и сервисный API сохранены.
- **Проверки.** До изменения прошёл 21 существующий целевой unit-тест. Дополнительные
  тесты на исходной реализации воспроизвели публикацию справочника после disposal
  и гонку параллельных инициализаций; последняя устранена объединением вызовов.
  Итоговый `npm run check` прошёл: ESLint, Prettier, 465 unit-тестов в 75 файлах,
  TypeScript и Vite production build. Новый файл содержит 14 тестов конкурирующих
  ответов, прав, команд, ошибок/повторов, фильтров, пагинации и жизненного цикла.
  В Chromium прошли 30 сценариев `contactsRedesign`, `contactsMonthlyStatistics`,
  `accessSalesContacts` и `recordActivityPagination`: состояния, разрешённые переходы,
  права, задержанные ответы, счётчики, история/комментарии за пределами 100 записей,
  сохранённый комментарий при ошибке чтения, клавиатура, Escape, возврат фокуса,
  защита черновика, axe, reduced motion и ширины 320/640/768/1024/1280 px.
- **Code Quality Guard.** Независимое ревью принято; ревьюер самостоятельно запустил
  39 целевых тестов в шести файлах, включая 14 новых. Блокирующих замечаний нет.
  Все изменённые composables ниже 200 строк, внутренние обработчики ниже 40 строк.
  Внешние setup-функции длиннее 40 строк сохранены как связанные декларации состояния,
  замыканий и явного интерфейса; дополнительное дробление ради порога не требуется.
  По рекомендации ревьюера уточнена граница cleanup: начатый многостраничный поиск
  комментария не отменяется на транспортном уровне, но не публикуется после disposal.
- **UI Design Guard.** Независимое ревью принято по исходникам и свежим снимкам
  панели на пяти обязательных ширинах. Палитра, controls, таблица/карточки, перенос
  длинного текста и размеры панели сохранены, нового overflow нет. Интерактивность
  и axe подтверждены основным браузерным прогоном; ревьюер отдельно их не запускал.
- **Ограничения.** Production SPA проверена с mock API и синтетическими данными;
  реальный Laravel, БД, внешний стенд и полный E2E suite не запускались.
  Первичный запуск Chromium не нашёл установленный браузер по sandbox-пути;
  после явного пути все 20 выбранных сценариев выполнились, но завершение preview
  зависло. Итоговый прогон 30 сценариев вне sandbox с отдельным временным preview
  завершился успешно. Миграции и OpenAPI не менялись.
  Repository hygiene сохраняет пять прежних ошибок ссылок из
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах);
  чистый `git archive 36dbf47e` подтвердил их и ещё четыре ссылки на локальные артефакты.
  Новых ошибок нет; `git diff --check` прошёл.
- **Файлы.** [Фасад](../frontend/admin/src/features/contacts/composables/useContactsWorkspace.ts),
  [список](../frontend/admin/src/features/contacts/composables/useContactsList.ts),
  [выбор карточки](../frontend/admin/src/features/contacts/composables/useContactSelection.ts),
  [справочники](../frontend/admin/src/features/contacts/composables/useContactDictionaries.ts),
  [команды](../frontend/admin/src/features/contacts/composables/useContactActions.ts),
  [регрессионные тесты](../frontend/admin/tests/contactWorkspaceConcurrency.test.ts),
  [архитектура](../docs/ARCHITECTURE.md#рабочая-область-обращений-admin).

### TASK-A159 — Поле ссылки на изображение или документ

- **Дата завершения.** 2026-12-28.
- **Исходный план.** Отделить поиск и подгрузку документов от выбора изображения
  в `MediaReferenceField`, переиспользовать совпадающие механизмы загрузки из TASK-A158
  и сохранить одиночный/множественный выбор.
- **Результат.** Фасад сохраняет props, permissions, fallback и события `modelValue`,
  `pending`, `uploading`. `MediaDocumentLibrary` отвечает за поиск, пагинацию, повтор,
  множественный выбор PDF и возврат фокуса после последней страницы. `MediaReferenceUpload`
  содержит PDF-dropzone и обычный input изображения. Общие название, описание изображения
  и действия загрузки вынесены в `MediaUploadFields` и переиспользованы `MediaImageUpload`.
  Асинхронное состояние остаётся в существующих `useMediaOptions`/`useInlineMediaUpload`.
  Строка поиска хранится в фасаде, чтобы переживать временное размонтирование списка
  при внешнем `loadOptions`. Отмена и закрытие освобождают pending/uploading;
  поздний upload не изменяет закрытую форму.
- **Проверки.** Девять новых тестов поля прошли на исходной реализации до рефакторинга.
  Итоговый `npm run check` прошёл: ESLint, Prettier, 451 unit-тест в 74 файлах,
  TypeScript и Vite production build. Двенадцать тестов поля покрывают пустой список,
  поиск, пагинацию, ошибку/повтор, выбранные файлы вне выдачи, снятие нескольких файлов,
  поздние ответы, права, upload PDF/image, отмену и закрытие, fallback и внешний загрузчик.
  В Chromium проверены 69 сценариев `brandDocuments`, `brandOverview`, `banners`, `media`,
  `categoryImages`, `appearance`, `page-intro`, `page-seo`: первый прогон — 68 passed,
  новый тест остановился на клике по скрытому native checkbox. Тест исправлен на
  клавиатурный Space, повтор нового сценария прошёл. Целевые ESLint/Prettier после
  исправления также прошли. Проверены клавиатура, Escape, возврат фокуса, touch,
  axe и ширины 320/640/768/1024/1280 px.
- **Code Quality Guard.** Независимое ревью принято. Ревьюер выявил потерю строки поиска
  при `document + loadOptions`: дефект воспроизведён тестом и исправлен хранением query
  в фасаде; исправление подтверждено повторным ревью и 28 независимо запущенными целевыми
  тестами. Изменённые production-компоненты, script setup, composables и обработчики
  ниже порогов. Блокирующих замечаний нет.
- **UI Design Guard.** Независимое ревью принято по исходникам и свежим Chromium-снимкам
  empty/pending/error/success и множественного выбора. PDF проверены на 320/1280 px,
  редактор изображения — на всех пяти обязательных ширинах. Оформление, UI primitives,
  подписи, focus и штатная прокрутка сохранены; новых overflow не обнаружено.
- **Ограничения.** Браузерные проверки используют production SPA и mock API;
  реальный Laravel/Nuxt, внешний стенд и полный E2E suite не запускались.
  Использован временный IPv6 preview и установленный Chromium вне sandbox: процессы
  внутри sandbox не были доступны браузеру. БД, миграции и API не менялись.
  Repository hygiene в read-only Python Docker сохраняет пять прежних ошибок ссылок;
  чистый `git archive bd59b363` подтвердил их и ещё четыре ссылки на локальные артефакты.
  Все учтены в [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах),
  новых ошибок нет. `git diff --check` прошёл.
- **Файлы.** [MediaReferenceField](../frontend/admin/src/features/media/components/MediaReferenceField.vue),
  [MediaDocumentLibrary](../frontend/admin/src/features/media/components/MediaDocumentLibrary.vue),
  [MediaReferenceUpload](../frontend/admin/src/features/media/components/MediaReferenceUpload.vue),
  [MediaUploadFields](../frontend/admin/src/features/media/components/MediaUploadFields.vue),
  [MediaImageUpload](../frontend/admin/src/features/media/components/MediaImageUpload.vue),
  [unit-тесты](../frontend/admin/tests/mediaReferenceField.test.ts),
  [браузерные проверки](../frontend/admin/e2e/brandDocuments.spec.ts),
  [архитектура](../docs/ARCHITECTURE.md#выбор-и-загрузка-изображений-admin).

### TASK-A158 — Выбор, загрузка и предпросмотр изображения

- **Дата завершения.** 2026-12-28.
- **Исходный план.** Разделить выбор из библиотеки, локальный файл и диалог просмотра
  в `MediaImageEditor`, переиспользовать `useInlineMediaUpload` и `useMediaOptions`.
- **Результат.** Фасад сохраняет props, события, права, fallback, очистку и восстановление
  выбора. `MediaImageLibrary` владеет раскрытием медиатеки и возвратом фокуса после выбора,
  `MediaImageUpload` — локальным файлом, проверкой формата, полями загрузки и отменой,
  `MediaImageViewer` — полноэкранным диалогом и ошибкой изображения. Пока выбран локальный
  файл, заблокирован и уже раскрытый selector. После отмены фокус возвращается в dropzone.
  Общий upload освобождает ссылку на локальный файл при завершении scope и игнорирует
  поздние успех/ошибку: закрытый редактор не выбирает файл. Новые object URL не создаются.
- **Проверки.** До рефакторинга прошли 432 unit-теста и production build. Регрессионные
  тесты до исправления воспроизвели сохранение File после завершения scope.
  Итоговый `npm run check` прошёл: ESLint, Prettier, 439 unit-тестов в 73 файлах,
  TypeScript и Vite production build. Проверены 59 сценариев Chromium в `media`,
  `categoryImages`, `appearance`, `page-intro`, `page-seo` и `brandDocuments`:
  права, выбор, очистка и восстановление, отмена, ошибки/повтор загрузки, pending/uploading,
  Escape, возврат фокуса, touch, axe и ширины 320/640/768/1024/1280 px.
  Первичный прогон — 59 passed; после уточнения блокировки — 58 passed и ошибка нового
  тестового локатора изменившейся подписи кнопки. Локатор исправлен, затронутый сценарий
  повторно прошёл; целевые ESLint и Prettier также прошли. Unit-тесты проверяют fallback
  без подмены недоступного media id, read-only retry, ошибку/reopen viewer, сброс событий
  при unmount и поздние ответы upload.
- **Code Quality Guard.** Независимое ревью принято, блокирующих замечаний нет.
  После дополнений ревьюер повторно проверил 12 целевых тестов. Рекомендация покрыть
  раскрытую библиотеку при pending выполнена unit- и браузерной проверкой.
  Фасад `MediaImageEditor` оставлен целым при 301 строке: script setup около 125 строк,
  композиция поля, миниатюра и прежние локальные стили связаны; дальнейшее дробление
  ради порога не выделяет самостоятельной ответственности. Новые компоненты,
  composable и обработчики ниже порогов.
- **UI Design Guard.** Независимое ревью принято. По реальным Chromium-снимкам проверены
  empty/pending/error/success, полноэкранный просмотр, hover и touch на обязательных ширинах.
  Замечание об активном виде раскрытого selector при pending исправлено:
  `disabled || pending`; исправление подтверждено повторным ревью. Палитра,
  размеры предпросмотра и UI primitives сохранены, блокирующих замечаний нет.
- **Ограничения.** Chromium использует production SPA и mock API; реальный Laravel/Nuxt,
  внешний стенд и полный E2E suite не запускались. Изменений БД, миграций и публичного
  API нет. Начатый upload продолжает исполняться сервером после закрытия формы,
  но его результат не связывается с закрытым редактором. Для локального E2E использован
  временный IPv6 preview: IPv4 localhost в окружении недоступен. Штатный repository
  hygiene в read-only Python Docker сохраняет пять прежних ошибок ссылок;
  чистый `git archive cb0281da` подтвердил их и ещё четыре прежние ссылки на локальные
  артефакты — всё учтено в [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Новых ошибок ссылок нет, `git diff --check` прошёл.
- **Файлы.** [MediaImageEditor](../frontend/admin/src/features/media/components/MediaImageEditor.vue),
  [MediaImageLibrary](../frontend/admin/src/features/media/components/MediaImageLibrary.vue),
  [MediaImageUpload](../frontend/admin/src/features/media/components/MediaImageUpload.vue),
  [MediaImageViewer](../frontend/admin/src/features/media/components/MediaImageViewer.vue),
  [useInlineMediaUpload](../frontend/admin/src/features/media/composables/useInlineMediaUpload.ts),
  [тесты поля](../frontend/admin/tests/appearanceLogo.test.ts),
  [тесты upload](../frontend/admin/tests/inlineMediaUpload.test.ts),
  [браузерные проверки](../frontend/admin/e2e/categoryImages.spec.ts),
  [архитектура](../docs/ARCHITECTURE.md#выбор-и-загрузка-изображений-admin).

### TASK-A157 — Состояние страницы и композиция редактора блоков

- **Дата завершения.** 2026-12-28.
- **Исходный план.** Отделить выбор и загрузку страницы от списка в `PagesWorkspace`,
  разделить список блоков, настройки и SEO в `PageBlocksEditor`, сохранив существующие
  composables и редакторы типов блоков.
- **Результат.** `usePagesWorkspace` координирует выбор по URL, загрузку, команды страниц
  и обновление preview; `PagesNavigation` отображает список и пагинацию. `PageBlockList`
  владеет выбором типа нового блока и отображением списка, `PageSettingsPanel` — настройками
  и вступлением, `PageSeoPanel` — индексацией и SEO. Общий черновик, выбранный блок,
  вкладки и guard переходов остаются в `PageBlocksEditor`. Панели используют прежний
  `v-show`, сохраняются keys и независимые pending/uploading файлов блока, вступления и SEO.
  Запоздалые ответы игнорируются при смене страницы и после остановки watcher.
  Публичные props/events/expose, маршруты, права, сохранение/публикация и стили сохранены;
  backend, API и схема БД не менялись. Владение секциями уточнено в инструкциях Admin.
- **Фиксация поведения.** На исходной версии `0c68417d` прошли production build,
  профильные unit-тесты и 31 Chromium-сценарий. Девять новых unit-проверок выбора страницы,
  прямого URL, обратного порядка ответов/ошибок, повторной загрузки и перехода на главную
  прошли до и после рефакторинга. Новый браузерный сценарий также прошёл на исходной сборке:
  отмена перехода сохраняет три выбранных файла, подтверждённый переход размонтирует
  прежние поля, а возврат открывает пустые поля без старых pending-состояний.
- **Проверки Admin.** `npm run check` прошёл: ESLint без предупреждений, Prettier,
  432 unit-теста в 72 файлах, `vue-tsc` и Vite production build. Итоговый профильный
  Playwright-прогон — 81 Chromium-сценарий: страницы, блоки, главная, вступление, SEO,
  рабочие области, закреплённые действия, навигация и права. Проверены добавление,
  выбор, порядок и удаление блоков, сохранение, публикация, отказы и повтор загрузки,
  файлы, клавиатура и focus, axe и ширины 320/640/768/1024/1280 px.
  После дополнения E2E и исправления размещения диалога повторно прошли профильные
  ESLint/Prettier. Решение сверено с Vue 3.5.44 и документацией по
  [component v-model](https://vuejs.org/guide/components/v-model.html) и
  [очистке watcher](https://vuejs.org/guide/essentials/watchers.html#side-effect-cleanup).
- **Code Quality Guard.** Независимое ревью принято. Выявлен и устранён сдвиг backdrop
  при вложении диалога удаления в панель с `space-y-3`: подтверждение возвращено на
  прежний уровень вне вкладок. Ревьюер подтвердил исправление; Chromium проверил
  полное покрытие viewport, Escape, возврат фокуса и удаление. Блокирующих замечаний нет.
  Изменённые Vue-компоненты и script setup ниже порогов; `usePagesWorkspace` ниже 200 строк.
  Его функция длиннее 40 строк как композиция состояния, watchers и коротких команд;
  дополнительное дробление не даёт самостоятельной ответственности.
- **UI Design Guard.** Независимое ревью принято. Все 66 общих baseline/final PNG
  побайтово совпадают. Визуально проверены блоки 320/640 px, гармошка 768 px,
  настройки 1024 px, главная 1280 px, SEO 320/1280 px и диалог удаления 1280×900 px.
  Утверждённая палитра и UI-kit сохранены, блокирующих замечаний нет.
- **Ограничения.** Браузерные проверки используют локальную production-сборку с mock API
  и тестовым HTML в preview iframe; реальный Laravel/Nuxt, внешний стенд и полный E2E suite
  не запускались. Штатный repository hygiene в read-only Python Docker сохраняет пять
  прежних ошибок ссылок TASK-A170. Чистый `git archive 0c68417d` подтверждает те же пять
  и ещё четыре ссылки на локальные артефакты, уже учтённые в TASK-A170. Новых ошибок нет;
  `git diff --check` прошёл.
- **Файлы.** [PagesWorkspace](../frontend/admin/src/features/pages/components/PagesWorkspace.vue),
  [usePagesWorkspace](../frontend/admin/src/features/pages/composables/usePagesWorkspace.ts),
  [PagesNavigation](../frontend/admin/src/features/pages/components/PagesNavigation.vue),
  [PageBlocksEditor](../frontend/admin/src/features/pages/components/PageBlocksEditor.vue),
  [PageBlockList](../frontend/admin/src/features/pages/components/PageBlockList.vue),
  [PageSettingsPanel](../frontend/admin/src/features/pages/components/PageSettingsPanel.vue),
  [PageSeoPanel](../frontend/admin/src/features/pages/components/PageSeoPanel.vue),
  [unit-тесты](../frontend/admin/tests/pagesWorkspace.test.ts),
  [браузерные проверки](../frontend/admin/e2e/content-blocks.spec.ts),
  [инструкции Admin](../frontend/admin/AGENTS.md).

### TASK-A156 — Границы редакторов страниц и главной

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Устранить встречные импорты внутренних компонентов `pages` и
  `homepage`, определить владельца общих редакторов блоков и SEO и типизированный интерфейс.
- **Результат.** Редакторы `PageBlocksEditor`, `PageBodyEditor`, `PageSeoEditor` и композиция
  `HomePageWorkspace` принадлежат `pages`. Прежние `HomePageBodyEditor` и `HomePageSeoEditor`
  перенесены и переименованы без копий и адаптеров. Дополнительно перенесён редактор body:
  его импорт из `BlockSettings` и обратная зависимость от `BodyContent` тоже замыкали модули.
  Осталась одна зависимость `pages → homepage` через сервис и типы API, обратных импортов нет.
  Команды и состояния `PageEditorBindings`/`PageEditorHandle` и интерфейс вложенного редактора
  главной проверяются через `satisfies` в `defineExpose` и общую сборку TypeScript.
  Общие редакторы остаются предметными компонентами, вне UI-kit. Маршруты, права, черновик,
  публикация, preview и независимые pending/uploading медиа сохранены; backend/API/БД не менялись.
- **Фиксация поведения.** До переноса на `e331aae1` прошли сборка, 16 профильных unit-тестов
  и 31 production Playwright-сценарий. Добавлены проверки загрузки канонической главной,
  embedded/самостоятельного режима, передачи saved/pending и ошибки с повтором, а также
  независимых pending/uploading SEO-изображения с сохранением текстовых метаданных.
- **Проверки Admin.** Итоговый `npm run check` прошёл: ESLint без предупреждений, Prettier,
  423 unit-теста в 71 файле, `vue-tsc` и Vite production build. Прошёл 41 профильный
  Chromium-сценарий: 31 для страниц/главной/блоков/SEO/вступления/рабочих областей и 10 для
  прав и навигации. Проверены прямые ссылки, сохранение, preview, отдельная публикация,
  медиа, unsaved guards, клавиатура и focus, axe, ширины 320/640/768/1024/1280 px.
  Решение сверено с Vue 3.5.44 из lock-файла и документацией по
  [defineExpose и распаковке refs](https://vuejs.org/api/sfc-script-setup#defineexpose).
- **Code Quality Guard.** Независимый ревьюер проверил исходники, потребителей, тесты,
  зависимости и ветви сохранения/публикации/медиа. Замечание к неисполняемой type-проверке
  в Vitest устранено: контракт проверяется непосредственно в собираемом `src`, тест удалён;
  исправление подтверждено ревьюером. Блокирующих замечаний нет. Прежние превышения
  размеров `PagesWorkspace` и `PageBlocksEditor`, включая script setup последнего, оставлены
  для TASK-A157; 405 строк `PageBodyEditor` — прежние типизированные секции без новой логики,
  разбор учтён в TASK-A167. Дальнейшее разделение не входит в изменение границ модулей.
- **UI Design Guard.** Независимое ревью принято. Шаблоны трёх перенесённых компонентов
  совпадают с исходными, все 66 итоговых PNG побайтово совпадают с baseline. Ревьюер визуально
  проверил SEO 320 px, баннеры 640 px, блоки 768 px, настройки 1024 px и главную 1280 px.
  Палитра и стили сохранены; новых визуальных дефектов нет.
- **Ограничения.** Браузерные проверки используют локальную production-сборку с mock API
  и тестовым HTML в preview iframe; реальный Laravel/Nuxt, внешний стенд и полный E2E suite
  не запускались. Штатный repository hygiene в read-only Python Docker сохраняет пять
  прежних ошибок ссылок TASK-A170. Чистый `git archive e331aae1` подтверждает все пять
  и ещё четыре ссылки на незакоммиченные локальные артефакты, уже учтённые в той же задаче.
  Новых ошибок ссылок нет; `git diff --check` прошёл.
- **Файлы.** [Контракт редактора](../frontend/admin/src/features/pages/types/editor.types.ts),
  [HomePageWorkspace](../frontend/admin/src/features/pages/components/HomePageWorkspace.vue),
  [PageBodyEditor](../frontend/admin/src/features/pages/components/PageBodyEditor.vue),
  [PageSeoEditor](../frontend/admin/src/features/pages/components/PageSeoEditor.vue),
  `PagesWorkspace.vue`, `PageBlocksEditor.vue`, `BlockSettings.vue`, `views/HomePageView.vue`,
  `tests/homePageWorkspace.test.ts`, `tests/pageSeo.test.ts`, `tests/homeBannerBlocks.test.ts`;
  правила Admin, карта редактора и историческая ссылка в `TASK_C002_REPORT.md` обновлены.

### TASK-A155 — Общие шаги и результат импорта Excel в Admin

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Объединить повторяющиеся шаги, результат, прогресс, скачивание
  шаблона/отчёта и возврат фокуса в Excel-сценариях цен/статусов и групп.
- **Результат.** Общие `ProductExcelImportWorkspace` и `useProductExcelImport`
  оставляют тексты и API в сценарных workspace/composables. Переиспользован
  `ProductImportStatus`; при `failed` нет значка успеха, кнопка отчёта и запрос
  зависят от `has_error_file`, а не числа ошибок. Прогресс строк Excel и папок ZIP
  рассчитывается одной функцией, неизвестный итог остаётся неопределённым.
  `useFileImport` исключает параллельный опрос, лишний таймер и повторный запрос
  после конечного ответа; поздние upload/status/download после размонтирования
  не применяются. KeepAlive сохраняет фоновое задание при SPA-переходах. Общий
  возврат фокуса не обращается к отключённой кнопке и не забирает фокус другой страницы.
  Сохранены маршруты, права, тексты сценариев, API, утверждённые цвета и сценарии товаров/ZIP.
  Backend, OpenAPI и схема БД не менялись.
- **Фиксация поведения.** До изменений прошли 6 прежних workflow-тестов;
  дополнительно зафиксированы успех и частичный результат обоих Excel-сценариев.
  Воспроизведены значок успеха при failed импорта цен и проблемы жизненного цикла
  опроса/поздней загрузки. Итоговые 31 целевой unit-тест покрывают результат,
  доступность отчёта, границы прогресса, шаблон/отчёт, сетевой отказ скачивания
  с повтором, дубли опроса и закрытие во время upload/status/download.
  Проверка архитектуры компонентов прослеживает UI-kit через новый общий workspace.
- **Проверки Admin.** `npm run check` прошёл: ESLint без предупреждений,
  Prettier, 419 unit-тестов в 70 файлах, TypeScript и production-сборка Vite.
  Прошли 30 Playwright-сценариев Chromium: товары/ZIP, оба Excel-сценария,
  ожидание/неизвестный итог/прогресс/успех/частичный результат/сбой, скачивание,
  сетевой отказ опроса и повтор, смена вкладок и маршрутов, клавиатура и фокус,
  права и выход из сессии с задержанным upload/status. Проверены пять ширин
  320, 640, 768, 1024 и 1280 px, overflow и axe с утверждённым контрактом палитры.
  Решение сверено с Vue 3.5.44 из lock-файла и официальной документацией по
  [effectScope/onScopeDispose](https://vuejs.org/api/reactivity-advanced.html#effectscope)
  и [жизненному циклу KeepAlive](https://vuejs.org/api/composition-api-lifecycle.html#onactivated).
- **Code Quality Guard.** Независимое ревью исходников, потребителей, тестов и повторная
  проверка дополнений завершились без блокирующих замечаний; ревьюер отдельно
  запустил 57 workflow/component-тестов. Рекомендации по скачиванию закрыты тестами.
  Изменённые Vue-компоненты меньше 300 строк, script setup меньше 150,
  composables меньше 200, вложенные обработчики меньше 40. Тела фабрик composables
  больше 40 строк оставлены целыми: они координируют одно состояние и возвращают
  его публичный интерфейс; механическое разделение не улучшает ответственность.
- **UI Design Guard.** Независимое ревью кода и фактических Chromium-снимков default,
  processing, partial и failed на пяти ширинах прошло без блокирующих замечаний.
  Проверены сохранение палитры, UI-kit, отсутствие overflow, отчёт, отсутствие успеха
  при failed, активные/отключённые состояния и видимый клавиатурный фокус.
  Рекомендация унифицировать outline заголовков через `admin-focus` необязательна:
  текущий browser outline видим, стили сохранены.
- **Ограничения.** Браузерные проверки используют локальную production-сборку с mock API;
  реальный backend/worker и внешнее окружение не проверялись. Полная проверка
  repository hygiene сохраняет пять прежних ошибок ссылок; чистая копия исходной
  `b7e75ed2` подтверждает их и ещё четыре ссылки на локальные артефакты —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Новых ошибок ссылок нет. `git diff --check` прошёл.
- **Файлы.** [Общий workspace](../frontend/admin/src/features/products/components/ProductExcelImportWorkspace.vue),
  [цены/статусы](../frontend/admin/src/features/products/components/ProductPriceStatusImportWorkspace.vue),
  [группы](../frontend/admin/src/features/products/components/ProductGroupImportWorkspace.vue),
  [статус](../frontend/admin/src/features/products/components/ProductImportStatus.vue),
  [общий Excel workflow](../frontend/admin/src/features/products/composables/useProductExcelImport.ts),
  [сценарий цен](../frontend/admin/src/features/products/composables/useProductPriceStatusImport.ts),
  [сценарий групп](../frontend/admin/src/features/products/composables/useProductGroupImport.ts),
  [передача/опрос/скачивание](../frontend/admin/src/features/products/composables/useFileImport.ts),
  [товары/ZIP](../frontend/admin/src/features/products/composables/useProductImport.ts),
  [прогресс](../frontend/admin/src/features/products/utils/importProgress.ts),
  [unit](../frontend/admin/tests/productImportWorkflow.test.ts),
  [границы компонентов](../frontend/admin/tests/catalogComponents.test.ts),
  [E2E](../frontend/admin/e2e/productImport.spec.ts), [архитектура](../docs/ARCHITECTURE.md).

### TASK-A154 — Подготовка данных и представление выдачи каталога

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Отделить получение данных страницы от сборки JSON, согласовать
  подготовку `index` и `filterOptions`, загрузить связи до сериализации.
- **Результат.** `CatalogController` передаёт валидированные параметры в
  `PublicCatalogPageQuery`. Query получает активную категорию, категории, бренды,
  навигацию, необязательные фильтры и пагинацию; общая подготовка контекста используется
  также компактным endpoint вариантов фильтров. Типизированные `PublicCatalogPage`
  и `PublicCatalogContext` отделяют данные от HTTP. `PublicCatalogCollection` и
  `PublicCatalogContextResource` формируют JSON без SQL. Сохранены `meta.active_category`,
  SEO, навигация, отсутствие `filters` без запроса, формат filter-options без `data`
  и стандартные pagination links с исходными query parameters. API/OpenAPI, схема БД
  и UI-код не менялись.
- **Фиксация поведения.** До рефакторинга прошли 152 целевых SQLite-теста
  (1218 assertions, 2 условных пропуска). Добавлены 13 тестовых случаев: эквивалентность
  страницы с отсутствующим `include_filters`, значениями `0` и `1`; варианты фильтров
  для восьми областей; SEO и изображения; постоянное число запросов для 1 и 24 карточек;
  отсутствие SQL при сериализации всей страницы в обоих режимах и filter-options.
- **Backend-проверки.** Полный SQLite suite: 1451 тест, 14410 assertions,
  13 предусмотренных пропусков. Целевой набор после рефакторинга: SQLite —
  155 тестов, 1242 assertions, 2 условных пропуска; PostgreSQL 17.9 — 155 тестов,
  1259 assertions без пропусков. PostgreSQL работала в эфемерном контейнере с test-only
  БД после safety guard и миграций, без обращения к development-БД. Прошли Pint всего
  backend (897 файлов), PHPStan, `composer architecture`, `composer validate --strict`,
  OpenAPI lint/conventions, проверка совместимости и `git diff --check`.
  Решение сверено с установленным Laravel 13.43.0 и документацией Laravel 13 по
  [Resources и пагинации](https://laravel.com/docs/13.x/eloquent-resources)
  и [eager loading](https://laravel.com/docs/13.x/eloquent-relationships#eager-loading).
- **Витрина.** Сборка и типы Nuxt прошли. 18 Playwright-сценариев проверили SSR SEO,
  JSON-LD, пагинацию, восстановление после ошибки подгрузки, смену фильтров и сортировки
  с mock API. Дополнительный браузерный smoke с реальным Laravel/PostgreSQL и
  27 синтетическими товарами подтвердил SSR товаров и SEO, добавление второй страницы
  без дублей и без `include_filters`, сброс подгрузки при сортировке и эквивалентность
  фильтров/навигации для бренда и коллекции. Ошибок гидратации не обнаружено.
- **Code Quality Guard.** Независимый ревьюер проверил Controller, новые Query/DTO/Resources,
  потребителей, тесты и механизм пагинации Laravel; блокирующих замечаний нет.
  Новые production-классы и методы не превышают пороги разбора. UI Design Guard
  не требуется: интерфейс и его код не менялись.
- **Ограничения.** Полный PostgreSQL feature suite и внешнее окружение не проверялись.
  `composer audit --locked` сохраняет 53 предупреждения для 13 пакетов при неизменных
  manifest/lock — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Repository hygiene сохраняет пять прежних ошибок ссылок исходной `543f9178`, новых нет —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Первый запуск Playwright не нашёл Chromium из-за подмены пути профиля в sandbox;
  повтор с установленным браузером прошёл.
- **Файлы.** [Controller](../backend/app/Http/Controllers/Api/V1/CatalogController.php),
  [Query](../backend/app/Queries/PublicCatalogPageQuery.php),
  [данные страницы](../backend/app/Data/PublicCatalogPage.php),
  [данные контекста](../backend/app/Data/PublicCatalogContext.php),
  [коллекция](../backend/app/Http/Resources/PublicCatalogCollection.php),
  [ресурс контекста](../backend/app/Http/Resources/PublicCatalogContextResource.php),
  [API-проверки](../backend/tests/Feature/Api/PublicCatalogPageTest.php),
  [проверки сериализации](../backend/tests/Feature/Api/PublicCatalogSerializationTest.php),
  [архитектура](../docs/ARCHITECTURE.md#границы-предметных-сценариев), журналы задач.

### TASK-A153 — Границы ответственности сервиса товаров

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Сопоставить семь зависимостей `ProductManagementService`
  со сценариями создания, обновления и удаления. Выделить самостоятельный сценарий
  только при упрощении зависимостей, иначе обосновать сохранение структуры.
- **Результат.** Сервис сохранён целиком. Создание использует четыре зависимости,
  обновление — пять, удаление — две; предметные проверки уже изолированы.
  Выделение удаления за прежним фасадом заменило бы одну зависимость другой,
  а прямое разделение потребителей добавило бы точку входа без упрощения атомарных операций.
  В архитектуре зафиксированы карта зависимостей, потребители, порядок блокировок,
  включая условную блокировку корневой категории при выдаче SKU, и границы аудита
  импорта. Production-код, API/OpenAPI, миграции и UI не менялись.
- **Дополнительное покрытие.** 10 новых тестовых случаев (104 assertions) проверяют
  откат создания, префикса и счётчиков SKU при отказе активации; откат обновления
  и уже записанной истории slug при позднем сбое аудита; сохранение инвариантов
  при `deferAudit`. Поздний сбой удаления восстанавливает товар, изображения,
  группу, аудит и задачи очистки. Повтор проверяет обе ветви группы (2→1 и 3→2),
  точные снимки/изменения состава, единственную cleanup job и исполнение очистки.
- **Проверки.** Полный SQLite-прогон с seed 48048: 1438 тестов, 14339 assertions,
  13 предусмотренных пропусков. На PostgreSQL 17.9 прошли 373 целевых feature-теста
  (2939 assertions): прямые изменения, импорты товаров/категории/цен/групп,
  коллекции, SKU, активация, аудит и SEO-история. Дополнительно прошли 15 конкурентных
  integration-сценариев (112 assertions) изменения товара и состава группы,
  назначения коллекции и удаления против загрузки изображений. Использованы
  эфемерные контейнеры, test-only БД после safety guard и миграций, `.env.example`
  и синтетические ключи; development-сервисы не изменялись.
- **Общие проверки.** Pint всего backend (890 файлов), PHPStan, `composer architecture`,
  `composer validate --strict`, совместимость OpenAPI с `5679aecc` и `git diff --check`
  прошли. Сверены установленный Laravel 13.43.0 и документация Laravel 13 по
  [транзакциям](https://laravel.com/docs/13.x/database#database-transactions),
  [блокировкам](https://laravel.com/docs/13.x/queries#pessimistic-locking)
  и [очередям после commit](https://laravel.com/docs/13.x/queues#jobs-and-database-transactions).
- **Code Quality Guard.** Независимый разбор границ и итоговое ревью исходников
  подтвердили сохранение структуры и достаточность новых проверок; блокирующих
  замечаний нет. Уточнение условной блокировки корневой категории повторно проверено.
  `update` (44 строки, сложность 17) оставлен целиком: порядок блокировок, проверок,
  записи и аудита виден в одном атомарном сценарии; выделение класса ради метрики
  не упрощает зависимости. UI Design Guard не требуется: UI-код не затронут.
- **Ограничения.** `RefreshDatabase` проверяет lifecycle after-commit callbacks через
  testing transaction manager и откат savepoint. Отдельный worker и Redis queue suite
  повторно не запускались; новые тесты исполняют cleanup job через `handle()`.
  Полный PostgreSQL feature suite и браузер не запускались. Полный SQLite-прогон
  выполнен с `memory_limit=1G`. `composer audit --locked` возвращает 53 предупреждения
  для 13 пакетов при неизменных manifest/lock — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Repository hygiene сохраняет ровно пять ошибок исходной `5679aecc`, новых нет —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
- **Файлы.** [Проверки создания и обновления](../backend/tests/Feature/ProductMutationBoundaryTest.php),
  [проверки удаления](../backend/tests/Feature/ProductDeletionBoundaryTest.php),
  [архитектура](../docs/ARCHITECTURE.md#границы-предметных-сценариев), журналы задач.

### TASK-A152 — Разделение проверок форматированного текста

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Отделить обход дерева в `RichTextContent` от проверки типов узлов,
  атрибутов, оформления и ссылок, сохранив ограничения и правила обычного текста.
- **Результат.** `RichTextContent` отвечает за сериализованный размер, глубину, число узлов,
  обход и разделители текста. Новый `RichTextNodeValidator` проверяет поля и типы узлов,
  непосредственных детей, атрибуты, оформление и ссылки. Сохранены `toPlainText`, сообщения
  ошибок, различие отсутствующих и явно пустых/`null` полей, обязательность текста
  у потребителей, ограничения 200000 байт, глубины 16 и 5000 узлов включительно.
  API/OpenAPI, схема БД и интерфейс не менялись.
- **Фиксация поведения.** До и после рефакторинга прошли 144 теста (791 assertions), включая
  111 новых unit-кейсов с точными границами, Unicode, вложенными списками, переносами,
  пустым текстом, неизвестными полями/узлами, атрибутами, оформлением и ссылками.
  На SQLite и PostgreSQL 17.9 прошли 33 API-теста (596 assertions на каждом движке):
  создание и обновление страниц и юридических документов, fallback обычного текста,
  аккордеоны, изоляция черновика, предпросмотр, публикация, валидация и права.
  PostgreSQL также проверена до рефакторинга; использованы эфемерные контейнеры,
  test-only БД после safety guard и миграций, `.env.example` и синтетические ключи.
- **Общие проверки.** Два полных SQLite-прогона прошли: 1428 тестов, 14235 assertions,
  13 предусмотренных пропусков в каждом; второй прогон с seed 48048. Pint всего backend
  (888 файлов), PHPStan, `composer architecture`, `composer validate --strict`, совместимость
  OpenAPI с `4f460195` и `git diff --check` прошли. Сверены документация Laravel 13
  по custom validation rules и PHP по `json_encode`; установлен Laravel 13.43.0.
- **Code Quality Guard.** Независимый ревьюер проверил изменения, тесты и потребителей.
  10154 сравнительных вызова с `4f460195` (seed 48048, оба режима обязательности текста)
  совпали по тексту, классам исключений и сообщениям. Исправлена и повторно подтверждена
  точность PHPStan assertion у проверки типа оформления. Блокирующих замечаний нет.
  `children()` сохранён целиком: 14 строк и сложность 12 объединяют локальные инварианты
  контейнерного узла, без обхода и сборки текста; отдельный helper ради метрики не улучшает
  чтение. Остальные новые/изменённые методы ниже порогов, оба класса короче 250 строк.
  UI Design Guard не требуется: UI-код не затронут.
- **Ограничения.** Браузерные редакторы не запускались; их сохранение, предпросмотр
  и публикация проверены через API. Полные прогоны выполнены с `memory_limit=1G`:
  `composer test` с лимитом контейнера 128 МБ останавливается на нехватке памяти;
  это воспроизведено на чистом `git archive 4f460195` в отдельном контейнере.
  `composer audit --locked` возвращает 53 предупреждения для 13 пакетов, как и `4f460195`
  ([TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit)).
  Repository hygiene возвращает те же пять ошибок ссылок, что и `4f460195`
  ([TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах)); новых нет.
- **Файлы.** [RichTextContent](../backend/app/Support/RichTextContent.php),
  [RichTextNodeValidator](../backend/app/Support/RichTextNodeValidator.php),
  [unit-тесты](../backend/tests/Unit/Support/RichTextContentTest.php),
  [архитектура](../docs/ARCHITECTURE.md#границы-предметных-сценариев), журналы задач.

### TASK-A151 — Читаемое представление событий аудита

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Разделить `AuditEventPresenter::details` и `value` по видам изменений
  и правилам форматирования, сохранив явный перечень служебных полей и маскирование.
- **Результат.** Отдельные private-методы формируют снимки и изменения полей, статусы
  заказов/обращений с историческими подписями, переходы оплаты и ответственных, служебные
  данные. Скалярные подписи и вложенные массивы форматируются отдельно. Сохранены порядок,
  суммы без дополнительного округления, неизвестные ключи бизнес-снимков и коды,
  поведение пустых/неполных значений и исключение неизвестных служебных полей.
  Маскирование остаётся в `AuditLogService`; API/OpenAPI, схема БД и UI не менялись.
- **Проверки поведения.** До рефакторинга прошли 28 тестов `AuditPresentationTest`
  (55 assertions), включая новые проверки точных подписей/порядка, частичных изменений,
  вложенных справочных значений, импорта, статусов, ответственных и отсутствия утечек
  синтетических чувствительных данных. После рефакторинга все 72 теста аудита прошли
  на SQLite и PostgreSQL 17.9 (239 assertions на каждом движке, seed 48048 для PostgreSQL).
  Использованы эфемерные контейнеры, test-only БД после safety guard и миграций,
  копия исходников с `.env.example` и синтетическими ключами.
- **Общие проверки.** Три полных SQLite-прогона прошли: 1317 тестов, 14040 assertions,
  13 предусмотренных пропусков, seed 48048; последний прогон — после итогового упрощения.
  Pint всего backend (886 файлов), PHPStan, `composer architecture`,
  `composer validate --strict`, совместимость OpenAPI с `89dedede` и `git diff --check`
  прошли. Сверены документация Laravel 13 по API Resources/тестированию и существующий
  pipeline ресурса в установленной версии 13.43.0.
- **Code Quality Guard.** Независимый ревьюер проверил Presenter, Resource, Query,
  запись/снимки аудита, подписи, тесты и потребителя Admin. На финальном варианте
  10 000 детерминированных вложенных наборов metadata строго совпали с `89dedede`
  (seed 48048). Блокирующих замечаний нет. Сложный форматировщик переходов разделён
  по особому правилу исторических статусов и общему правилу остальных переходов;
  повторное ревью подтвердило исправление. Класс — 174 строки, методы не длиннее 19 строк,
  максимальная сложность — 10; новых слоёв/зависимостей нет. UI Design Guard не требуется.
- **Ограничения.** `composer audit --locked` возвращает прежние 53 предупреждения
  для 13 пакетов; результат воспроизведён на исходном manifest/lock `89dedede` —
  [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Проверка ссылок сохраняет прежние ошибки —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Полный PostgreSQL feature suite, браузер и отдельный HTTP-сервер не запускались;
  изменения запросов, миграций и UI отсутствуют.
- **Файлы.** [Presenter](../backend/app/Support/AuditEventPresenter.php),
  [тесты](../backend/tests/Feature/Audit/AuditPresentationTest.php),
  [архитектура](../docs/ARCHITECTURE.md), журналы [TODO](TODO.md) и [DONE](#task-a151--читаемое-представление-событий-аудита).

### TASK-A150 — Единое представление статусов обращений

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Убрать повторяющееся представление статусов обращений в ответах
  `statuses` и `workflow`, сохранив переходы только в workflow и их правила в предметном коде.
- **Результат.** Общие поля `code`, `name`, `is_terminal` формирует `ContactRequestStatusResource`.
  Наследующий ресурс `ContactWorkflowStatusResource` добавляет `allowed_transitions`
  из прежнего enum. Controller возвращает коллекции ресурсов после прежней авторизации.
  Обёртка `data`, порядок, коды, подписи, конечные статусы и переходы сохранены;
  простой JSON счётчиков, API/OpenAPI, потребители Admin и схема БД не менялись.
- **Проверки поведения.** До рефакторинга прошли 11 SQLite-тестов workflow и счётчиков
  (85 assertions), включая добавленные отказы `401`/`403` для прежнего справочника статусов.
  После рефакторинга прошли 20 целевых SQLite-тестов (3361 assertions), 72 PostgreSQL-теста
  обращений и защиты admin-ответов от кэширования (530 assertions, seed 48048),
  15 unit-тестов потребителя Admin `contactWorkflow.test.ts`. Проверены точный JSON обоих
  справочников, отсутствие переходов в прежнем ответе, запрет доступа, переходы и счётчики.
- **Общие проверки.** Полный SQLite-набор: 1299 тестов, 14011 assertions, 13 предусмотренных
  пропусков (seed 48048). Pint всего backend (886 файлов), PHPStan, `composer architecture`,
  `composer validate --strict`, совместимость OpenAPI с `efcfda8c` и `git diff --check` прошли.
  PostgreSQL 17.9 и миграции проверены в эфемерном контейнере после safety guard;
  итоговые проверки выполнялись на копии исходников с `.env.example` и синтетическим ключом.
  Первый полный SQLite-прогон без example environment имел сбои и прервался на лимите 128 MiB;
  после настройки окружения и лимита 1 GiB весь набор прошёл без изменений кода.
  Сверены документация Laravel 13 и реализация resource collection в установленной версии.
- **Code Quality Guard.** Независимый ревьюер проверил Controller → Resources, enum,
  маршруты, policy, сервис переходов, счётчики, OpenAPI и потребителей Admin.
  Блокирующих замечаний нет. Два ресурса оправданы разными контрактами, общие поля
  описаны один раз; конструктор совместим с collection/mapInto. Изменённые классы
  и методы ниже порогов разбора. UI не менялся, UI Design Guard не требуется.
- **Ограничения.** `composer audit --locked` сообщает 53 предупреждения для 13 пакетов
  неизменённого lock-файла — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Проверка ссылок находит пять прежних ошибок в рабочей папке и девять в чистом
  `git archive efcfda8c`; новых ошибок нет — [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Браузер и отдельный HTTP-сервер не запускались; полный PostgreSQL feature suite
  не запускался, проверен набор обращений. Изменений SQL и миграций нет.
- **Файлы.** [Controller](../backend/app/Http/Controllers/Api/V1/Admin/ContactRequestController.php),
  [общий ресурс статуса](../backend/app/Http/Resources/ContactRequestStatusResource.php),
  [ресурс workflow](../backend/app/Http/Resources/ContactWorkflowStatusResource.php),
  [тесты](../backend/tests/Feature/Api/ContactWorkflowTest.php), журналы задач.

### TASK-A149 — Проверка фильтров публичного каталога

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Разделить проверки цены, структуры JSON, доступности характеристик,
  значений и границ диапазона в `PublicCatalogRequest::after`; передавать подготовленные
  данные в `PublicCatalogQuery` без повторного разбора JSON и выборки справочников.
- **Результат.** Проверки выделены в отдельные методы Request. Типизированный
  `PublicCatalogAttributeFilter` передаёт характеристику и проверенные критерии
  в Query через Controller. Query применяет готовые предикаты без зависимости от HTTP;
  определения характеристик переиспользуются для метаданных. Параметры, порядок проверок,
  плоские ключи `attributes.ID`, коды и тексты ошибок `422`, точное сравнение `BigDecimal`
  и существующие SQL-предикаты сохранены. API/OpenAPI и схема БД не менялись.
- **Проверки поведения.** До рефакторинга прошли 52 теста фильтров на SQLite
  (384 assertions, один предусмотренный пропуск) и 117 тестов публичного каталога
  на PostgreSQL (691 assertions). После рефакторинга те же проверки прошли;
  финальный PostgreSQL-набор с дополнительной проверкой точности: 118 тестов,
  700 assertions. Проверены JSON, лимиты 20 характеристик, 50 значений и размера строки,
  чужие/недоступные характеристики, списки, текст, даты, boolean, пустые и односторонние
  границы, обратные точные интервалы. PostgreSQL различает реальные соседние значения
  `9999999999999999.00000001` и `9999999999999999.00000002` при `min`, `max` и равном диапазоне.
  Тест запросов до и после подтверждает одну загрузку определений и одну загрузку options
  для валидации, товаров и метаданных; N+1 не добавлен.
- **Общие проверки.** Полный SQLite-набор: 1298 тестов, 14009 assertions, 12 пропусков;
  финальный повтор в случайном порядке (seed 48048): 1299 тестов, 14009 assertions,
  13 пропусков, включая новый PostgreSQL-only тест точных decimal. Pint всего backend,
  PHPStan, `composer architecture`, `composer validate --strict`, совместимость OpenAPI
  и `git diff --check` прошли. Тестовые миграции выполнены на эфемерной PostgreSQL 17.9
  после safety guard; рабочие БД и storage не использовались. Сверены документация Laravel 13
  и вызов `FormRequest::after` в установленной версии 13.43.0.
- **Code Quality Guard.** Независимый ревьюер проверил Request → Controller → DTO → Query,
  потребителей, контракт и тесты. Блокирующих замечаний нет. Рекомендация по реальной
  выборке точных decimal применена и повторно одобрена; PostgreSQL-тест прошёл.
  SHA-256 пяти изменённых PHP-файлов совпали с проверенной копией. Изменённые классы
  ниже порогов размера. `products` (36 строк, сложность 15) и прежний `scope`
  (21 строка, сложность 11) остаются последовательным построением одной выборки;
  дальнейшее деление простых условий не улучшает текущую задачу. UI не менялся.
- **Ограничения.** `composer audit --locked` сообщает 48 предупреждений для 13 пакетов
  неизменённого lock-файла — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Проверка ссылок находит пять прежних ошибок в рабочей папке и девять в чистом
  `git archive e645eb57`; новых ошибок нет — [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Отдельный HTTP-сервер, worker и браузер не запускались; полный PostgreSQL feature suite
  не запускался, проверен публичный каталог. SQLite не подтверждает точность SQL NUMERIC.
- **Файлы.** [Request](../backend/app/Http/Requests/Api/V1/PublicCatalogRequest.php),
  [DTO](../backend/app/Data/PublicCatalogAttributeFilter.php),
  [Controller](../backend/app/Http/Controllers/Api/V1/CatalogController.php),
  [Query](../backend/app/Queries/PublicCatalogQuery.php),
  [тесты](../backend/tests/Feature/Api/PublicCatalogFilterTest.php),
  [архитектура](../docs/ARCHITECTURE.md#границы-предметных-сценариев), журналы задач.

### TASK-A148 — Правила замены состава группы вариантов

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Разделить загрузку и блокировку товаров, проверки состава,
  распределение ролей характеристик, сравнение общих значений и сохранение
  в `ProductGroupManagementService::replaceComposition`; сверить правила с Excel-импортом.
- **Результат.** Выделен `ProductGroupCompositionValidator` с отдельными методами
  загрузки и блокировки, проверки категории/бренда и занятости товара, осей, ролей,
  наличия значений и сравнения общих характеристик. Сервис сохраняет транзакции,
  запись связей и аудит. Ручное редактирование, preflight и исполнение Excel,
  повторная проверка при изменении характеристик используют один набор правил.
  Порядок блокировок и ошибок, тексты и ключи ошибок, JSON-сравнение, права,
  API/OpenAPI и схема БД сохранены; migrations не добавлялись.
- **Проверки поведения.** До и после рефакторинга прошли 111 тестов и 578 assertions
  на SQLite. Матрица ручного и bulk-обновления проверяет 17 отказов: минимальный
  состав, отсутствующий и занятый товар, разные категории/бренды, недоступные,
  неподходящие и повторные оси, отсутствие значения оси, конфликт/повтор/лимит
  индивидуальных ролей, несовпадение общего значения. Дополнительно проверены
  пропуски общих значений, типы и порядок JSON-списков, одинаковые варианты,
  порядок осей и индивидуальных характеристик, аудит, откат после записи связей
  при отказе аудита и успешный повтор. Excel-тест проверяет изменение данных
  после preflight: отказ второй группы откатывает первую, обе группы и аудит
  остаются целыми, повторное исполнение не дублирует ошибку; новый импорт после
  исправления проходит. Порядок товаров остаётся без отдельного sort-поля и
  без гарантии SQL-сортировки, состав сравнивается независимо от порядка.
- **PostgreSQL.** На эфемерной PostgreSQL 17.9 прошли 110 feature-тестов,
  577 assertions и 8 конкурентных сценариев с независимыми PHP-процессами,
  74 assertions: создание/обновление группы одновременно со сменой категории
  или бренда, в обоих порядках. Миграции выполнены после safety guard только
  в allowlisted тестовых БД. Рабочие БД, storage и очередь не использовались.
- **Общие проверки.** Два последовательных полных SQLite-прогона: каждый
  1279 тестов, 13745 assertions, 12 предусмотренных пропусков. Pint всего backend (883 файла), PHPStan,
  `composer architecture`, `composer validate --strict`, совместимость OpenAPI
  и `git diff --check` прошли. Первый полный запуск изолированной копии имел
  три ошибки локали; подключение штатного `.env.example` устранило их без изменения кода.
- **Code Quality Guard.** Независимый ревьюер проверил все четыре входа сервиса,
  импорт, транзакции, блокировки, ошибки, аудит и тесты. Рекомендации по проверке
  порядка и типам применены, дополненные тесты повторно одобрены; блокирующих
  замечаний нет. SHA-256 всех четырёх изменённых PHP-файлов совпали с проверенной
  Docker-копией. Новый валидатор и его методы ниже порогов. Прежний `applyBulk`
  (49 строк, сложность 11) остаётся координацией одной атомарной операции;
  его дополнительное деление не относится к выделению правил состава.
  UI не менялся, UI Design Guard не требуется.
- **Ограничения.** `composer audit --locked` сообщает 53 прежних предупреждения
  для 13 пакетов неизменённого lock-файла — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Проверка документации находит прежние нерабочие ссылки, подтверждённые на чистой
  исходной ревизии `a317da00` — [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Отдельный queue worker, HTTP-сервер и браузер не запускались: очередь и UI не менялись.
- **Файлы.** [Сервис](../backend/app/Services/ProductGroupManagementService.php),
  [валидатор](../backend/app/Services/ProductGroupCompositionValidator.php),
  [тесты состава](../backend/tests/Feature/Services/ProductGroupCompositionTest.php),
  [Excel-тесты](../backend/tests/Feature/Api/ProductGroupImportTest.php),
  [архитектура](../docs/ARCHITECTURE.md#состав-групп-вариантов), журналы задач.

### TASK-A147 — Сохранение главной страницы и общего оформления

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Отделить объединение полей шапки и подвала, проверку медиа
  и синхронизацию блоков черновика в `HomePageManagementService::update`.
  Сохранить единую транзакцию, порядок блокировок и запись аудита.
- **Результат.** Выделены методы применения атрибутов, объединения шапки и подвала,
  блокировки медиа и синхронизации CMS-черновика. Они остаются внутри одного сервиса:
  новых слоёв и зависимостей нет. `update` сохраняет прежний порядок блокировок,
  записи обеих моделей, синхронизации `page_media` и аудита. Пропущенные необязательные
  поля старых клиентов сохраняются; явные `null` и пустые списки очищают допустимые
  поля. Сохранение не публикует контент или оформление. Схема БД, migrations,
  API/OpenAPI и зависимости не менялись.
- **Проверки поведения.** До и после рефакторинга прошли 73 теста и 652 assertions
  на SQLite: главная, оформление, заметка меню и ссылки подвала. Дополнены проверки
  обоих write-path, согласованности старой записи и CMS-черновика, очистки и пропусков,
  неизменности copyright и опубликованного снимка, слайдера, SEO, порядка и состояния
  блоков, состава аудита. Удалённое медиа и переход на private disk после валидации
  откатывают обе модели и связи, не оставляют аудит и допускают успешный повтор.
  Существующие тесты подтверждают фильтры, независимую публикацию и откат при отказе аудита.
- **Полные проверки.** Два последовательных SQLite-прогона: каждый 1234 теста,
  13609 assertions, 12 предусмотренных пропусков. Первый запуск с лимитом PHP 128 МиБ
  остановился на прежнем ZIP-тесте `ProductImageImportTest`; оба успешных запуска
  использовали `memory_limit=1G` (пик 137 МиБ). На изолированной PostgreSQL 17.9
  прошли 104 теста и 1169 assertions: главная, оформление, шапка, подвал, CMS-блоки,
  медиатека и предпросмотр. Рабочие БД и storage не использовались. Pint всего backend
  (881 файл), PHPStan, `composer architecture`, `composer validate --strict`,
  совместимость OpenAPI и `git diff --check` прошли.
- **Code Quality Guard.** Независимый ревьюер проверил изменения, потребителей,
  тесты и архитектуру. Замечание по типам извлечённых методов исправлено, PHPStan
  повторно прошёл; ревьюер подтвердил исправление и закрытие без блокирующих замечаний.
  SHA-256 сервиса и теста совпали с проверенными Docker-копиями. Превышений порогов
  у изменённого production-класса и методов нет. UI не менялся, UI Design Guard не требуется.
- **Ограничения.** Межпроцессные конкурентные гонки и ручная проверка в браузере
  не выполнялись; порядок блокировок сверён по коду. `composer audit --locked`
  сообщает 48 предупреждений для 13 пакетов неизменённого lock-файла —
  [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Repository hygiene сообщает пять прежних ошибок ссылок; чистый архив HEAD
  воспроизвёл те же ошибки и ещё четыре ссылки на локальные артефакты —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Эти общие проверки остаются неуспешными до исправления своих задач.
- **Файлы.** [Сервис](../backend/app/Services/HomePageManagementService.php),
  [тесты](../backend/tests/Feature/Api/HomePageManagementTest.php),
  [архитектура](../docs/ARCHITECTURE.md) и журналы задач.

### TASK-A146 — Разделение подготовки и записи экспорта товаров

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Разделить колонки, настройку листов, преобразование товаров
  и потоковую запись XLSX после TASK-A142. Сохранить фильтры, аудит и очистку файла.
- **Результат.** `ProductExportService` подготавливает колонки и выборку со связями
  через `lazy(500)`, управляет временным файлом и аудитом. `ProductExportColumns`
  описывает упорядоченные характеристики и колонки изображений; `ProductExportRowMapper`
  формирует значения менеджерского и SEO-листов. `ProductExportWorkbookWriter`
  настраивает три листа, записывает строки и закрывает writer. Сохранены порядок,
  подписи, изображения, экранирование списков, коллекции и группы, форматы денег
  и дат, ведущие нули, буквальные формулы, оформление и повторный импорт.
  [Границы ответственности](../docs/ARCHITECTURE.md#границы-предметных-сценариев) обновлены.
- **Проверки поведения.** До разделения прошли 16 тестов и 185 assertions.
  После — 70 целевых тестов и 752 assertions на изолированной PostgreSQL 17:
  экспорт, повторный импорт, коллекции, оформление Excel, аудит и отказы.
  Частично записанная книга удаляется при ошибке преобразования изображения;
  готовая книга удаляется при ошибке аудита с сохранением исходного исключения.
  Эти два cleanup-теста дополнительно прошли нативным PHP на Windows: 7 assertions,
  без принудительного GC. Проверяется весь отдельный каталог: Windows `tempnam`
  сокращает префикс имени файла. Рабочие БД и storage не использовались.
- **Замер.** Одинаковая синтетическая выборка: 5000 товаров, 12 multiselect-характеристик
  (60000 значений), по изображению на товар, общая коллекция и группа вариантов.
  В отдельных PHP-процессах до и после — 85 SQL-запросов, пик памяти экспорта
  66,5 МиБ и прирост 14 МиБ после подготовки фикстуры. XML всех файлов `xl/*`
  совпал по SHA-256, включая листы и стили. Проверялось сохранение затрат и содержимого.
- **Полные проверки.** Два последовательных SQLite-прогона прошли: каждый по
  1229 тестов, 13540 assertions и 12 предусмотренных пропусков. Pint всего backend,
  PHPStan, `composer architecture`, `composer validate --strict`, совместимость
  OpenAPI с HEAD и `git diff --check` прошли. Первый запуск runner без `.env`
  дал три ошибки английских сообщений в `AdminAuthenticationTest` и
  `AttributeManagementTest`; оба полных успешных прогона использовали
  `APP_LOCALE=ru` и `APP_FALLBACK_LOCALE=ru` из `.env.example`.
  Схема БД, migrations, API и зависимости не менялись.
- **Code Quality Guard.** Независимое ревью production-кода, потребителей, тестов
  и документации без блокирующих замечаний; финальное подтверждение получено.
  Ревьюер независимо повторил 38 тестов и 394 assertions на SQLite и сверил
  SHA-256 четырёх production-файлов с тестовой копией. Преобразование select/multiselect
  выделено по смыслу в `optionValue`; превышений порогов у изменённых production-классов
  и методов нет. UI не менялся, UI Design Guard не требуется.
- **Ограничения.** Ручное открытие в Excel не выполнялось. `composer audit --locked`
  сообщает 48 предупреждений для 13 пакетов неизменённого lock-файла —
  [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Repository hygiene сообщает пять прежних ошибок ссылок; чистый архив HEAD
  воспроизвёл те же ошибки и ещё четыре ссылки на локальные артефакты —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Эти общие проверки остаются неуспешными до исправления своих задач.
- **Файлы.** [Сервис](../backend/app/Services/ProductExportService.php),
  [колонки](../backend/app/Support/ProductExportColumns.php),
  [преобразование строк](../backend/app/Services/ProductExportRowMapper.php),
  [запись книги](../backend/app/Services/ProductExportWorkbookWriter.php),
  [контрактные тесты](../backend/tests/Feature/Api/ProductExportTest.php),
  [cleanup-тесты](../backend/tests/Feature/Services/ProductExportFailureTest.php),
  [архитектура](../docs/ARCHITECTURE.md) и журналы задач.

### TASK-A145 — Разбор листов групп вариантов

- **Дата завершения.** 2026-12-24.
- **Исходный план.** Разделить проверку книги, распознавание версии заголовков,
  чтение «Группы» и «Состав» и формирование ошибок. Сохранить пропуски колонок,
  скрытые справочники и различие между отсутствующим и пустым списком индивидуальных ролей.
- **Результат.** `ProductGroupWorkbookReader` отвечает за книгу, обязательные листы
  и наличие групп; новый `ProductGroupWorkbookSheetReader` — за заголовки обоих
  форматов, нормализацию ячеек, лимиты, группы, состав и ошибки неполных строк.
  Сохранены порядок, форматы и тексты ошибок, ведущие нули SKU и ключей,
  скрытые справочники и семантика индивидуальных ролей. В `finally` используется
  существующий `XlsxReaderCleanup` для книги и активного XML-потока.
- **Исправление номеров строк.** На исходном коде шесть регрессионных сценариев
  воспроизвели смещение физических номеров после пустых строк и обход лимита
  на разреженных листах. Чтение сохраняет пустые строки OpenSpout: видимые данные
  разрешены в физических строках 2–5001, ошибки сохраняют лист, строку и SKU
  до сохранённого отчёта. Пустые строки и данные за пределами колонок шаблона
  не создают строки импорта. Обновлены [границы](../docs/ARCHITECTURE.md#границы-предметных-сценариев)
  и [описание импорта](../docs/API.md#товары).
- **Проверки поведения.** До рефакторинга прошли 27 тестов и 93 assertions.
  После — 63 целевых теста и 488 assertions на изолированной PostgreSQL 17:
  импорт групп, роли характеристик, планирование и экспорт. На Windows нативным
  PHP прошли пять проверок cleanup (12 assertions) без принудительного GC:
  успех, неверные заголовки обоих листов, повреждённый архив и отсутствующий XML-лист.
  Использованы синтетические файлы, отдельные тестовые БД и storage.
- **Полные проверки.** Два последовательных SQLite-прогона прошли: каждый по
  1224 теста, 13487 assertions и 12 предусмотренных пропусков. Pint всего backend,
  PHPStan, `composer architecture`, `composer validate --strict`, OpenAPI compatibility
  с HEAD и `git diff --check` прошли. Схема БД, migrations, API schemas и lock-файл
  не менялись; миграционные проверки отдельно не требовались.
- **Code Quality Guard.** Независимое ревью production-кода, тестов, потребителей
  и документации без блокирующих замечаний. Изменённые классы и методы укладываются
  в пороги; разделение выполнено по ответственности. Независимо повторён
  `ProductGroupImportTest`: 40 тестов, 155 assertions; SHA-256 подтвердил соответствие
  тестовой копии финальным исходникам. UI не менялся, UI Design Guard не требуется.
- **Ограничения.** Ручная проверка в Excel и отдельный worker не запускались:
  изменено только чтение книги; существующие тесты проходят через `ProcessProductImport`.
  `composer audit --locked` сообщает 48 предупреждений для 13 пакетов неизменённого
  lock-файла — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Repository hygiene сообщает пять прежних ошибок ссылок; чистый архив HEAD
  воспроизвёл те же ошибки и ещё четыре ссылки на локальные артефакты —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Эти общие проверки остаются неуспешными до исправления своих задач.
- **Файлы.** [Reader](../backend/app/Services/ProductGroupWorkbookReader.php),
  [чтение листов](../backend/app/Services/ProductGroupWorkbookSheetReader.php),
  [тесты](../backend/tests/Feature/Api/ProductGroupImportTest.php),
  [архитектура](../docs/ARCHITECTURE.md), [API guide](../docs/API.md) и журналы задач.

### TASK-A144 — Чтение книги товаров и разбор заголовков

- **Дата завершения.** 2026-12-23.
- **Исходный план.** Разделить обход листов, проверку структуры, разбор технических
  и русских заголовков и привязку SEO. Сохранить границу преобразования значений
  в `ProductImportRowMapper::localize`, единое закрытие книги и отсутствие записи при чтении.
- **Результат.** `ProductWorkbookReader` обходит листы и связывает SEO товаров по SKU;
  `ProductWorkbookSheetReader` проверяет структуру строк и лимиты;
  `ProductWorkbookHeaderParser` разбирает заголовки и разрешает характеристики через
  SEO-лист либо справочник. Форматы, значения ячеек, порядок и тексты ошибок сохранены.
  Mapper продолжает преобразовывать значения и разрешать ссылки конкретной строки.
  Обновлено [описание границ](../docs/ARCHITECTURE.md#границы-предметных-сценариев).
- **Windows cleanup.** Исправлен прежний захват файла при раннем исключении:
  единый `finally` использует существующий `XlsxReaderCleanup` для книги и активного
  XML-потока. Независимый ревьюер воспроизвёл дефект на исходном HEAD `9b67cf05`:
  файл удалялся только после GC. После исправления все 27 новых тестов (75 assertions)
  прошли нативным PHP на Windows без GC, в том числе повреждённый архив, отсутствующий
  XML-лист, ошибки заголовков и превышение лимита. Ревьюер повторил финальный набор.
- **Проверки поведения.** До разделения прошли 91 целевой тест и 785 assertions.
  После — 102 целевых теста и 968 assertions на изолированной PostgreSQL 17: чтение,
  импорт, экспорт и коллекции. Финальный reader-набор отдельно повторён на PostgreSQL:
  27 тестов и 75 assertions. Рабочие БД и storage не использовались.
- **Полные проверки.** Два последовательных SQLite-прогона прошли: каждый по
  1196 тестов, 13403 assertions и 12 предусмотренных пропусков. Pint всего backend,
  PHPStan, `composer architecture`, `composer validate --strict`, OpenAPI compatibility
  и `git diff --check` прошли. Схема БД, migrations, API и lock-файл не менялись.
- **Code Quality Guard.** Финальное независимое ревью пройдено без блокирующих замечаний.
  Проверены новые файлы, потребители, оба формата, SEO, отказы и cleanup. Все изменённые
  production-классы и методы укладываются в пороги. UI не менялся, UI Design Guard не требуется.
- **Прежние ограничения.** Смещение номеров после полностью пустых строк и остаточный
  кеш при частичном открытии повреждённой книги не усугублены и учтены в
  [TASK-A175](TODO.md#task-a175--физические-номера-строк-в-общем-импорте-товаров) и
  [TASK-A176](TODO.md#task-a176--очистка-кеша-общего-xlsx-при-ошибке-открытия).
  `composer audit --locked` сообщает 53 предупреждения для 13 пакетов —
  [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Repository hygiene сообщает пять прежних ошибок ссылок —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Сравнение с чистым архивом HEAD подтвердило те же ошибки и ещё четыре отсутствующих
  локальных материала. Эти общие gates остаются неуспешными до исправления своих задач.
- **Файлы.** [Reader](../backend/app/Services/ProductWorkbookReader.php),
  [структура листов](../backend/app/Services/ProductWorkbookSheetReader.php),
  [заголовки](../backend/app/Services/ProductWorkbookHeaderParser.php),
  [тесты](../backend/tests/Feature/Services/ProductWorkbookReaderTest.php),
  [архитектура](../docs/ARCHITECTURE.md) и журналы задач.

### TASK-A143 — Общая обработка XML в шаблонах Excel

- **Дата завершения.** 2026-12-23.
- **Исходный план.** Объединить повторяющуюся обработку XML шаблонов товаров категории
  и групп вариантов после TASK-A142. Сохранить отдельные источники списков, именованные
  диапазоны категории и служебные ячейки ролей групп.
- **Результат.** Общий `ExcelTemplateXml` владеет открытием и закрытием ZIP в `finally`,
  чтением и записью XML, нормализацией цветов и порядка элементов шрифта, созданием правил
  списков и их вставкой в порядке SpreadsheetML. Генераторы сохраняют свои диапазоны,
  справочники, сообщения, текстовый формат идентификаторов и скрытые данные. Проверяются
  результаты записи частей и закрытия архива. API, схема БД и migrations не менялись.
- **Проверки поведения.** До и после рефакторинга прошли 55 целевых feature-тестов
  (693 assertions), включая шесть новых проверок XML и освобождения файлов при ошибках.
  Ещё 24 новых unit-теста (95 assertions) проверили порядок элементов, экранирование формул,
  чтение и запись частей, отказ открытия и закрытие удерживаемого объекта ZIP при исключении.
  На отдельной PostgreSQL 17 прошёл 101 целевой feature-тест (1203 assertions): шаблоны,
  импорт и повторный импорт товаров, групп, цен, коллекций, экспорт и оформление.
  Тестовая БД и storage были изолированы; рабочая БД не использовалась.
- **Полные проверки.** Два последовательных SQLite-прогона: по 1169 тестов,
  13328 assertions и 12 предусмотренных тестами пропусков, без ошибок. Выполнены напрямую
  через PHPUnit с `memory_limit=1G`. `composer validate --strict`, Pint по всему backend,
  PHPStan, `composer architecture` и OpenAPI compatibility прошли; контракт неизменен.
- **Excel и Windows.** Оба сгенерированных шаблона открыты в Microsoft Excel без запроса
  восстановления, затем закрыты без сохранения. На Windows PHP отдельно проверены оба
  файла после успеха и исключения: удерживаемый ZIP закрыт, файл сразу переименовывается
  и удаляется. Списки, скрытые справочники, диапазоны строк 2–5001 и запрет неверного ввода
  проверены по XML; ручное редактирование и сохранение в Excel не выполнялись.
- **Code Quality Guard.** Независимое ревью пройдено без блокирующих замечаний.
  Ревьюер отдельно повторил 24 unit-теста и проверил diff. Production-классы меньше
  250 строк, новые методы меньше 40. Прежние длинные `createTemplate` и `addRoleHelperCells`
  проверены: это связные предметные генерация и вставка служебных ячеек; механическое
  дробление не требуется. UI не менялся, UI Design Guard не требуется.
- **Ограничения общих gates.** `composer audit --locked` сообщает 43 предупреждения
  для 13 пакетов неизменного lock-файла — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Прежние ошибки ссылок repository hygiene учтены в
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Сравнение с `git archive HEAD` подтвердило отсутствие новых ошибок: пять в рабочем
  каталоге, девять в исходном архиве из-за четырёх отсутствующих локальных материалов.
  Эти общие gates остаются неуспешными до исправления соответствующих задач.
- **Файлы.** [ExcelTemplateXml](../backend/app/Support/ExcelTemplateXml.php),
  [шаблон групп](../backend/app/Services/ProductGroupImportTemplateService.php),
  [XML шаблона категории](../backend/app/Services/ProductImportTemplateValidationWriter.php),
  [unit-тесты](../backend/tests/Unit/Support/ExcelTemplateXmlTest.php),
  [feature-тесты](../backend/tests/Feature/Services/ExcelTemplateXmlTest.php),
  [архитектура](../docs/ARCHITECTURE.md), журналы TODO/DONE.

### TASK-A142 — Общие правила ячеек и заголовков Excel

- **Дата завершения.** 2026-12-23.
- **Исходный план.** Объединить совпадающие правила `row`, `stringValue`, `cellScalar`
  и `headerStyle` в шаблонах цен, групп и категории, отчётах ошибок цен и групп и экспорте
  товаров. Сохранить содержимое и оформление файлов, повторное чтение и импорт.
- **Результат.** Общий `ExcelWorkbookFormat` создаёт ячейки, строки и новый стиль
  заголовка при каждом вызове. Сохранены нули, пустые и логические значения, даты,
  ведущие нули SKU/штрихкодов, многострочный текст и буквальные строки с `=`.
  Отдельные правила отчёта групп, высоты и ширины, форматы денег и дат, расчёт высоты
  строк экспорта, справочники и XML-валидация остались в соответствующих генераторах.
- **Проверки поведения.** До рефакторинга прошли 91 существующий тест импорта/экспорта;
  четыре новые проверки содержимого и оформления также выполнены на исходных версиях
  всех шести генераторов из `cbee3575` — 137 assertions. После изменения прошли
  20 unit-тестов общих правил (107 assertions), 95 целевых feature-тестов на отдельной
  PostgreSQL 17 (1125 assertions), включая повторный импорт выгрузок, шаблонов и
  исправленного отчёта категории. Два последовательных полных SQLite-прогона:
  по 1139 тестов, 13155 assertions, 12 предусмотренных тестами пропусков, без ошибок.
- **Проверки качества.** `composer validate --strict`, Pint по всему backend, PHPStan,
  `composer architecture`, OpenAPI compatibility, пять тестов OpenAPI tooling и его lint
  прошли. Схема БД, migrations и API-контракт не менялись. Проверены diff и новые файлы.
- **Code Quality Guard.** Независимое ревью и повторная проверка пройдены без блокирующих
  замечаний. Рекомендация отдельно закрепить историческое преобразование Stringable
  с `=` в FormulaCell выполнена и подтверждена; исходная строка остаётся StringCell.
  Все изменённые production-классы меньше 250 строк. Прежние длинные методы создания
  файлов и XML проверены: они сохраняют ответственность конкретного сценария;
  разделение XML и экспорта предусмотрено TASK-A143/A146, механического дробления нет.
- **Прежние сбои общих проверок.** `composer audit --locked`: 53 предупреждения для
  13 пакетов при неизменном lock-файле — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Repository hygiene: пять прежних битых ссылок в рабочем каталоге, подтверждённых
  на исходной ревизии; в чистом архиве ещё четыре ссылки на локальные артефакты —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Эти общие gates остаются неуспешными до исправления соответствующих задач.
- **Условия запуска и ограничения.** Исходный `composer test` остановился на прежнем
  тесте большого изображения при стандартных 128 МБ; оба полных прогона выполнены
  напрямую через PHPUnit с `memory_limit=1G`. Первый параллельный PostgreSQL-прогон
  столкнулся с удалением общих временных файлов другим suite; повтор с отдельным
  tmpfs-хранилищем прошёл полностью. Рабочая БД не использовалась. Открытие файлов
  в Excel GUI и отдельный queue worker не проверялись. UI не менялся, UI Design Guard
  не требуется.
- **Файлы.** [ExcelWorkbookFormat](../backend/app/Support/ExcelWorkbookFormat.php),
  [шаблон цен](../backend/app/Services/ProductPriceStatusTemplateService.php),
  [отчёт цен](../backend/app/Services/ProductPriceStatusErrorReportService.php),
  [шаблон групп](../backend/app/Services/ProductGroupImportTemplateService.php),
  [отчёт групп](../backend/app/Services/ProductGroupImportErrorReportService.php),
  [шаблон категории](../backend/app/Services/ProductImportTemplateWriter.php),
  [экспорт](../backend/app/Services/ProductExportService.php),
  [unit-тесты](../backend/tests/Unit/Support/ExcelWorkbookFormatTest.php),
  [проверки файлов](../backend/tests/Feature/Services/ProductExcelFormattingTest.php),
  [архитектура](../docs/ARCHITECTURE.md), журналы TODO/DONE.

### TASK-A141 — Выход из ошибки каталога при недопустимой сортировке

- **Дата завершения.** 2026-12-23.
- **Исходный план.** Исправить повторный `422` после сброса
  `/catalog?sort=bad&price_from=1`, сохранив ошибку исходной ссылки, разрешённую
  сортировку и контекст каталога, категории, бренда и коллекции. Согласовать
  API-фикстуру с Laravel и проверить SSR, мобильный черновик, историю и `503`.
- **Результат.** Селектор сортировки и действия восстановления используют общий
  список пяти значений, совпадающий с `PublicCatalogRequest`. Сброс, применение
  фильтров и ссылка «Весь каталог» отбрасывают недопустимую сортировку. Прямой вход
  сохраняет URL и ошибку `422`; недоступность API остаётся `503`. На мобильном
  сброс меняет черновик до «Применить». Контекст страницы и допустимая сортировка
  сохраняются. Фикстура проверяет сортировку только у выдачи `/catalog`, как Laravel.
- **Проверки.** До исправления регрессионный тест упал на сохранённом `sort=bad`,
  отдельная SSR-проверка вернула ожидаемый `422`. После исправления прошли Nuxt
  typecheck, production build, Prettier приложения и изменённых E2E-файлов,
  7 unit-тестов и 93 целевых сценария Chromium. Проверены все пять сортировок,
  неверные/повторяющиеся/пустые параметры, сохранение контекста, назад/вперёд,
  успешный SSR после сброса, ссылки восстановления и `503` с неверной сортировкой.
  На 320, 640, 768, 1024 и 1280 px проверены overflow, Enter, Tab, Escape,
  возврат фокуса и отсутствие ошибок гидратации. Axe состояния ошибки — без находок.
- **Полный прогон.** 328 из 329 сценариев прошли. Прежний сбой аккордеона на `/about`
  подтверждён на исходной ревизии `13e9d87c` в пяти повторах из пяти и вынесен в
  [TASK-A174](TODO.md#task-a174--переключение-аккордеона-в-режим-уменьшенного-движения).
  Полный браузерный gate остаётся неуспешным до его устранения.
- **Code Quality Guard.** Независимое ревью пройдено без блокирующих замечаний.
  Рекомендации покрыть «Весь каталог» прямым E2E и ограничить проверку фикстуры
  выдачей выполнены и подтверждены ревьюером. Прежние превышения `useCatalog`
  (269 строк) и `CatalogPageBody` (642 строки, script 243) разобраны: изменённые
  обработчики короткие; разделение общей оркестрации учтено в TASK-A162/A163.
- **UI Design Guard.** Независимый ревьюер просмотрел 13 снимков ошибки,
  восстановления и мобильной панели на пяти ширинах и проверил исходники;
  блокирующих замечаний нет. Утверждённое оформление сохранено.
- **Файлы.** `useCatalog.ts`, `CatalogPageBody.vue`, новый `utils/catalogSort.ts`,
  `e2e/catalog.spec.ts`, `e2e/fixtures/catalog-api.mjs` в `frontend/client/`,
  [Client UI-kit](../docs/CLIENT_UI_KIT.md), `tasks/TODO.md` и `tasks/DONE.md`.
- **Ограничения.** Браузерные проверки используют изолированный тестовый API.
  Backend, API-контракт и схема БД не менялись; backend suite и PostgreSQL не
  запускались. Отдельного lint-скрипта у Client нет. Коммит не создавался.

### TASK-A140 — Защита поиска баннеров от запоздалых ответов

- **Дата завершения.** 2026-12-23.
- **Исходный план.** Защитить поиск в обоих местах использования `SliderFormDialog`
  от ответа начальной загрузки после поиска по Enter. Сбрасывать поиск при закрытии,
  повторном открытии и размонтировании; сохранять выбранные баннеры.
- **Результат.** `useSliders` применяет список, ошибку и окончание загрузки только от
  актуального запроса. Сброс инвалидирует прежние запросы и очищает состояние поиска,
  включая прямое закрытие после сохранения в обоих потребителях. Выбранные баннеры
  и порядок не меняются. Разметка, стили, API и схема БД сохранены.
- **Проверки.** До исправления 16 новых регрессионных проверок воспроизводили дефект.
  После исправления прошли ESLint без предупреждений, Prettier, TypeScript/Vite build,
  394 unit-теста в 70 файлах, включая 31 проверку `sliderBlock.test.ts`, и 7 сценариев
  Chromium: 5 новых сценариев поиска на ширинах 320, 640, 768, 1024 и 1280 px,
  существующий контекстный редактор и перенаправление старого URL. Проверены Enter,
  кнопка, ответы в обратном порядке, актуальная/устаревшая ошибка, loading/empty/retry,
  закрытие и повторное открытие, Escape, возврат фокуса, Tab, сохранение состава,
  отсутствие горизонтального overflow и axe с действующим контрактом палитры.
- **Code Quality Guard.** Независимое ревью пройдено без блокирующих замечаний.
  Рекомендация покрыть устаревшие ответы после актуальной ошибки и отказ после
  закрытия/размонтирования выполнена; ревьюер подтвердил её и независимо запустил
  31 unit-тест. Composable меньше 200 строк, обработчики меньше 40; внешняя функция
  координирует единое состояние редактора, дополнительное разделение не требуется.
- **UI Design Guard.** Независимо просмотрены скриншоты всех пяти ширин и проверены
  состояния диалога, UI primitives, фокус и клавиатура. Блокирующих замечаний нет.
- **Ограничения.** Браузерные проверки используют mock API; реальный backend не запускался.
  `SlidersWorkspace` проверен по коду и через composable: действующий старый маршрут
  перенаправляет в контекстный редактор. Полный Admin E2E и visual baseline не запускались:
  общие компоненты, layout и tokens не менялись. В Windows sandbox сначала отсутствовал
  Chromium, затем штатная остановка preview зависала; итоговый прогон с браузером из
  локального кеша и отдельно управляемым preview завершился успешно (7/7, exit 0).
- **Файлы.** [useSliders.ts](../frontend/admin/src/features/sliders/composables/useSliders.ts),
  [sliderBlock.test.ts](../frontend/admin/tests/sliderBlock.test.ts),
  [slider-search.spec.ts](../frontend/admin/e2e/slider-search.spec.ts),
  [контракт контентного редактора](../docs/CONTENT_WORKSPACE_UX.md#реализованный-редактор-блоков-task-c003)
  и журналы задач.

### TASK-A139 — Единое описание гарантий импорта в документации

- **Дата завершения.** 2026-12-23.
- **Исходный план.** После TASK-A138 устранить противоречие между полным откатом книги
  и пакетной записью, описать ошибки до записи, ошибки строк, сбой worker и продолжение
  для синхронного вызова, общего импорта через очередь и шаблона категории.
- **Результат.** Полный откат книги явно ограничен прямым `ProductImportService::import`.
  Для обоих режимов очереди описаны откат одной строки, атомарность контрольной точки,
  сохранение прежних результатов и повторная доставка. Разъяснены `completed`, `failed`,
  `failed_rows`, отдельные счётчики создания/обновления и отказ общего preflight без записи
  даже корректных строк. Уточнены отчёты, повторная загрузка и отложенное удаление исходника.
  В OpenAPI изменены только описания полей; контракт, поведение, код и схема БД сохранены.
- **Проверки.** `ProductImportTest|CategoryProductImportTest` на SQLite в памяти:
  54 теста, 582 assertions. OpenAPI lint/conventions, обратная совместимость с `d005d75d`
  и `git diff --check` прошли. Проверка документации даёт те же пять ошибок, что исходный
  HEAD `d005d75d`; новых ошибок нет — прежние учтены в [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
  Гарантии сверены с кодом, существующими PostgreSQL/Redis-тестами TASK-A138,
  актуальными подсказками Admin, листом «Инструкция» и документацией Laravel 13
  по [транзакциям](https://laravel.com/php/docs/13.x/database#database-transactions)
  и [очередям](https://laravel.com/php/docs/13.x/queues).
- **Ревью.** Независимый ревьюер проверил точность, согласованность и ссылки по регламенту
  Code Quality Guard. Уточнены бюджет 35 секунд между строками и типы ошибок, после которых
  обработка продолжается. Повторное ревью подтвердило исправления; блокирующих замечаний нет.
  Пороги кода и UI Design Guard неприменимы: изменена только документация.
- **Ограничения.** Полный backend suite и повтор PostgreSQL/Redis suite не запускались;
  их код изучен, результаты прежнего прогона сохранены в TASK-A138. Миграции и frontend
  проверки неприменимы. Устаревшее обещание о необязательности характеристик неактивного
  товара в Excel-инструкции выделено в [TASK-A173](TODO.md#task-a173--актуальные-правила-обязательных-характеристик-в-excel-инструкции).
- **Файлы.** [Гарантии очереди](../docs/QUEUE.md#product-imports),
  [руководство API](../docs/API.md#гарантии-импорта-товаров),
  [OpenAPI](../docs/openapi.json), [план аудита](TODO.md) и этот журнал.

### TASK-A138 — Проверка импорта на PostgreSQL с реальным обработчиком очереди

- **Дата завершения.** 2026-12-23.
- **Результат.** Расширен существующий blocking job очереди: синтетические XLSX загружаются
  через API и обрабатываются отдельным Redis worker на изолированной PostgreSQL 17.9.
  Проверены общий импорт и шаблоны категории, preflight без записи, поздние validation/SQL
  ошибки с откатом строки, сохранение/смена/очистка коллекции и ошибочные SKU редактирования.
  В обоих режимах подтверждены переход 100/101 строк и продолжение исходного задания после
  SIGKILL перед commit второй строки. Сверены SKU, товары, характеристики, URL, аудит,
  счётчики, отсутствие дублей, доступ владельца к читаемому XLSX ошибок и очистка исходника.
- **Проверки.** Redis queue suite: 15 тестов, 1 076 assertions; связанные import/audit/failure
  regression-тесты на SQLite: 85 тестов, 843 assertions. PHPStan, architecture guard,
  Pint `--test` (867 файлов), Composer manifest и OpenAPI lint/conventions прошли.
  Схема пересоздана на отдельной
  тестовой PostgreSQL; production migrations и API-контракт не менялись.
- **Качество кода.** Независимый Code Quality Guard проверил сценарии, изоляцию и повторы.
  Исправлены дублирование колонки коллекции в фикстуре и недетерминированная остановка
  worker; добавлены PostgreSQL `23505` и сравнение ошибок/плана при повторе. Общие helpers
  Redis/worker вынесены из прежнего smoke. Новые классы меньше 250 строк; длинные тестовые
  методы сохраняют единый Arrange/Act/Assert сценарий. Превышения прежнего smoke разобраны:
  его сценарии сохранены, общая инфраструктура выделена. Повторное независимое ревью
  подтвердило исправления и завершилось без блокирующих замечаний.
- **Ограничения.** Загрузка и чтение API проходят через Laravel HTTP kernel без отдельного
  веб-сервера и браузера. Для повторной доставки тест ускоряет срок одной Redis reservation;
  production retry/backoff остаются прежними. Полный backend suite не запускался.
  `composer audit --locked` сообщает 53 предупреждения для 13 пакетов неизменённого lock-файла —
  [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Проверка документации выявляет те же пять ошибок, что и на исходном HEAD —
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
- **Файлы.** [Сценарии импорта](../backend/tests/Integration/ProductImportQueueTest.php),
  [восстановление](../backend/tests/Integration/ProductImportQueueRecoveryTest.php),
  [фикстуры импорта](../backend/tests/Integration/ProductImportQueueTestCase.php),
  [общая инфраструктура](../backend/tests/Integration/RedisQueueTestCase.php),
  [прежний smoke](../backend/tests/Integration/RedisQueueDeliveryTest.php),
  [PHPUnit](../backend/phpunit.redis-queue.xml),
  [runner](../backend/scripts/run-redis-queue-integration.sh),
  [CI](../docs/CI.md#интеграция-очереди-redis) и [план аудита](TODO.md).

### TASK-A137 — Запрет создания товара через шаблон редактирования категории

- **Дата завершения.** 2026-12-23.
- **Результат.** Обработчик шаблона категории получает режим `editing` из заголовков
  XLSX, а не определяет его по значению SKU. Пустой SKU, пробелы, неизвестный SKU
  и SKU другой категории дают ошибку строки без создания товара. Числовая ячейка
  обновляет найденный SKU; текст с ведущими нулями сохраняет точное соответствие.
  Файл ошибочных строк сохраняет колонку SKU и режим редактирования при повторной загрузке.
  Создание без колонки SKU по-прежнему генерирует идентификатор на сервере.
- **Проверки.** До исправления пять из 11 новых регрессионных сценариев падали.
  После исправления прошли 33 теста шаблонов категории на SQLite и 83 теста импорта
  и аудита на изолированной PostgreSQL 17.9 с применением миграций. Проверены
  неизменность остальных товаров, аудит, номера и причины ошибок, скачивание отчёта,
  загрузка его через API и успешное обновление после исправления SKU.
  Полный SQLite-прогон: 1103 успешных теста и 12 условных пропусков, 12911 assertions.
  Первый полный прогон при лимите 128 МБ остановился на тесте большого ZIP-файла;
  повтор с `php -d memory_limit=512M vendor/bin/phpunit` завершился успешно.
  Pint, PHPStan, `composer architecture`, `composer validate --strict`, OpenAPI tooling,
  проверка совместимости контракта с исходной версией и `git diff --check` прошли.
- **Ревью.** Независимый Code Quality Guard проверил путь от читателя до записи,
  транзакции, права, ошибки, повторную загрузку, тесты и описание API. Повторное ревью
  документации завершено без замечаний. `process()` оставлен целым: 52 строки
  координируют ограниченный пакет и общую границу транзакций и checkpoint;
  текущая правка уменьшает ветвление. Интерфейс не менялся.
- **Ограничения.** Задание вызывалось через Laravel container; отдельный Redis worker
  остаётся в [TASK-A138](#task-a138--проверка-импорта-на-postgresql-с-реальным-обработчиком-очереди).
  Схема БД и OpenAPI не менялись. Аудит неизменённых Composer-зависимостей сообщил
  53 предупреждения для 13 пакетов — [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Проверка документации выявила пять прежних ошибок ссылок, подтверждённых на
  исходной версии `02bb31c9` — [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
- **Файлы.** [Сервис импорта категории](../backend/app/Services/CategoryProductImportService.php),
  [тесты шаблонов](../backend/tests/Feature/Api/CategoryProductImportTest.php),
  [правила API](../docs/API.md#товары), [план аудита](TODO.md).

### TASK-A136 — Сохранение, смена и очистка коллекции через очередь

- **Дата завершения.** 2026-12-23.
- **Результат.** При чтении сохранённого плана общий импорт XLSX применяет
  `collection_id`, если ключ есть. Целочисленный ID назначает или меняет коллекцию,
  `null` снимает её. Строки без ключа сохраняют текущее назначение.
- **Проверки.** До правки шесть регрессионных сценариев падали при сверке коллекции
  в БД. После правки прошли 11 тестов коллекций на SQLite и 54 теста импорта на
  изолированной PostgreSQL 17 с миграциями. Проверены загрузка XLSX, сохранённый план,
  сериализация задания, итоговые связи и счётчики, а также содержимое XLSX-отчёта
  для конфликта колонок, чужого бренда и недоступной коллекции. Полный SQLite-прогон
  дал 1092 успешных теста и 12 пропусков. Pint, PHPStan,
  `composer architecture`, `composer validate --strict` и проверки OpenAPI прошли.
- **Ревью.** Code Quality Guard проверил восстановление строки, валидацию при записи,
  совместимость и покрытие. Блокирующих замечаний и превышений порогов в изменённом
  сервисе нет. Длина сквозного теста отражает один сценарий от загрузки до итогового статуса.
- **Ограничения.** Отдельный Redis worker предусмотрен в [TASK-A138](#task-a138--проверка-импорта-на-postgresql-с-реальным-обработчиком-очереди).
  Зависимость распознавания старой колонки от архивной характеристики учтена в
  [TASK-A172](TODO.md#task-a172--импорт-старой-колонки-коллекции-без-архивной-характеристики).
  Аудит неизменённых Composer-зависимостей сообщил 52 предупреждения для 12 пакетов.
  Обновление зависимостей учтено в [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Проверка документации выявила пять ранее известных ошибок ссылок из
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
- **Файлы.** [Сервис общего импорта](../backend/app/Services/GenericProductImportService.php),
  [тесты коллекций](../backend/tests/Feature/Api/ProductCollectionImportTest.php),
  [правила импорта](../docs/API.md#коллекции-товаров), [план аудита](TODO.md).

### TASK-A135 — Полный откат ошибочной строки общего импорта

- **Дата завершения.** 2026-12-23.
- **Результат.** В общем импорте XLSX вложенная транзакция охватывает все изменения
  каталога из одной строки. При ошибке валидации или конфликте уникальности внешняя
  транзакция сохраняет ошибку и прогресс после отката изменений каталога. Системное
  исключение прерывает обработку строки и передаётся очереди для повтора.
- **Проверки.** До правки на SQLite воспроизведены три дефекта записи. После правки
  `ProductImportTest` прошёл по 21 тесту на SQLite и PostgreSQL 17. Проверены сохранение
  исходного товара, его коллекции, характеристик и редиректов, откат создания и расхода
  SKU, аудит, обработка соседней строки и повтор после сбоя записи статуса без дублей.
  Полный backend-прогон SQLite дал 1084 успешных теста и 12 пропусков.
  `composer validate --strict`, Pint, PHPStan и архитектурная проверка прошли.
  Схема БД и OpenAPI остались прежними.
- **Ревью.** Code Quality Guard проверил границы транзакций, обработку исключений,
  блокировки, повтор и пороги изменённого сервиса. В ответ на замечание добавлен тест
  сбоя записи статуса строки. Повторное ревью завершено без блокирующих замечаний.
- **Ограничения.** Проверка с отдельным Redis worker предусмотрена в
  [TASK-A138](#task-a138--проверка-импорта-на-postgresql-с-реальным-обработчиком-очереди).
  Аудит неизменённых Composer-зависимостей сообщил 52 предупреждения для 12 пакетов.
  Обновление зависимостей учтено в [TASK-A171](TODO.md#task-a171--устранение-предупреждений-composer-audit).
  Общая проверка документации по-прежнему выявляет пять ошибок ссылок из
  [TASK-A170](TODO.md#task-a170--восстановление-пяти-ссылок-в-исторических-отчётах).
- **Файлы.** [Сервис общего импорта](../backend/app/Services/GenericProductImportService.php),
  [тесты импорта](../backend/tests/Feature/Api/ProductImportTest.php), [план аудита](TODO.md).

### TASK-A168 — Проверка качества кода при каждой доработке

- **Дата завершения.** 2026-12-23.
- **Результат.** В корневом и трёх вложенных `AGENTS.md` закреплены самопроверка,
  тесты вместе с кодом и независимый Code Quality Guard для существенных изменений.
  Введены критерии разбора размера и сложности, порядок устранения замечаний
  и отдельная проверка любого изменения интерфейса. Обновлены архитектурные правила,
  карта документации, шаблон задачи и условия приёмки задач аудита.
- **Ревью.** Независимый ревьюер проверил согласованность правил. Уточнены критерии
  для крупного рефакторинга внутри одного слоя, область PHP-анализатора и порядок
  фиксации прежних сбоев. Повторное ревью подтвердило исправления без блокирующих замечаний.
- **Проверки.** Сверены девять порогов, включая три автоматические проверки PHP.
  Архитектурная проверка прошла без блокирующих нарушений. Новые ссылки и
  `git diff --check` проверены. Изменены только документы и инструкции.
- **Ограничения.** Общая проверка документации по-прежнему выявляет пять прежних
  ошибок ссылок. Их исправление выделено в TASK-A170, расширение CI — в TASK-A169.
- **Материалы.** [Регламент проверки кода](../docs/CODE_QUALITY_REVIEW.md),
  [шаблон задачи](../docs/templates/TASK.md), [план работ](TODO.md).

### Обложка бренда и компактное вступление

- **Дата завершения.** 2026-12-22.
- **Результат.** В форме бренда можно загрузить или выбрать из медиатеки
  отдельную обложку. Витрина показывает логотип в нижнем правом углу фотографии.
  Если обложки нет или она недоступна, логотип размещён под названием бренда.
  Маленькие оригиналы не увеличиваются. Обложки существующим брендам не назначались.
- **Проверки.** Миграция, откат и повторное применение в тестовой PostgreSQL,
  тесты API и OpenAPI, сборки, типы, форматирование и браузерные сценарии
  Admin и витрины. Независимый UI Design Guard проверил оба режима баннера
  и форму на пяти ширинах. В Admin сохранено утверждённое исключение контраста
  для информационной подсказки.
- **Материалы.** [Форма бренда](../docs/ADMIN_BRANDS_REDESIGN.md),
  [правило UI-033](../docs/CLIENT_UI_KIT.md#страницы-брендов-и-категории--ui-033--уточнено-2026-12-22),
  [порядок выпуска](../docs/OPENAPI_MIGRATION_PLAN.md#v370--обложка-бренда),
  [визуальная проверка](../design-qa.md#обложка-бренда-и-компактное-вступление--2026-12-22).

### Высота главного слайдера витрины

- **Дата завершения.** 2026-12-22.
- **Результат.** Главный слайдер на витрине и в сохранённом предпросмотре
  заполняет пространство от шапки до нижней границы окна. На коротком экране
  слайдер растёт по содержимому. Карусель брендов видна после прокрутки.
- **Проверки.** Типы, сборка, форматирование и браузерные проверки главной,
  предпросмотра, шапки и загрузки изображений. Независимый UI Design Guard
  проверил ширины 320–1920 px, короткие окна, клавиатуру и axe.
- **Материалы.** [Правило UI-046](../docs/CLIENT_UI_KIT.md#ui-046--2026-12-16--карусель-брендов-на-главной),
  [сценарии Playwright](../frontend/client/e2e/home-brand-carousel.spec.ts).

### Выравнивание полей расписания магазинов

- **Дата завершения.** 2026-12-22.
- **Результат.** Поля «Выходной», «Открытие» и «Закрытие» в одном ряду
  выровнены по нижнему краю. На узком экране поля времени располагаются ниже.
- **Проверки.** Сборка, lint, форматирование, 370 модульных тестов и четыре
  целевых сценария Chromium с axe прошли. UI Design Guard проверил раскладку
  от 320 до 1280 px. В расписании «Охотного ряда» при 1224×900 px границы
  трёх полей совпали.
- **Файлы.** `WorkingHoursDialog.vue`, `stores.spec.ts` и `CONTENT_WORKSPACE_UX.md`.

### Выбор времени в расписании магазинов

- **Дата завершения.** 2026-12-21.
- **Результат.** Поля «Открытие» и «Закрытие» используют `UiTimePicker`.
  Панель в стиле календаря показывает выбранные часы и минуты. Время можно
  ввести вручную или перенести из панели кнопкой «Применить».
- **Проверки.** Сборка, lint, форматирование, 370 модульных тестов и
  сценарии сохранения и отмены правок расписания в Chromium с axe прошли.
  UI Design Guard проверил ширины 320–1280 px, возврат фокуса и высокую
  контрастность. Панель проверена в расписании магазина «Охотный ряд».
- **Общий прогон Chromium.** 817 из 825 сценариев прошли в общем запуске.
  Проверки отмены правок расписания, календаря на 320 px и ошибки раздела
  «Права» прошли при целевом повторном запуске на финальной сборке.
  Четыре несовпадения эталонных скриншотов и сбой теста уведомлений
  воспроизвелись на исходной сборке.
- **Файлы.** Компоненты `UiTimePicker.vue`, `UiInput.vue`, `UiDialog.vue`,
  `WorkingHoursDialog.vue` и `UiKitShowcase.vue`. Проверки в
  `stores.spec.ts`, `appearance.spec.ts` и `uiKitShowcase.test.ts`.
  Описание в `UI_KIT.md` и `CONTENT_WORKSPACE_UX.md`.
- **Материалы.** [Сценарий редактирования](../docs/CONTENT_WORKSPACE_UX.md#общее-оформление-и-магазины-task-c004).

### Равная ширина панелей магазинов (UI-050)

- **Дата завершения.** 2026-12-21.
- **Результат.** При двухколоночной раскладке сведения и фото магазина
  занимают по половине ряда в общем контейнере.
- **Проверки.** Сборка, типы, форматирование, 7 модульных и 4 целевых
  браузерных теста. UI Design Guard проверил раскладку от 320 до 2560 px,
  в том числе обе панели по 564,5 px при ширине окна 1224 px.
- **Материалы.** [Правило UI-050](../docs/CLIENT_UI_KIT.md#ui-050--2026-12-21--список-магазинов-с-фото-справа).

### Панели магазинов в общем контейнере (UI-050)

- **Дата завершения.** 2026-12-21.
- **Результат.** Бежевая панель со сведениями и фото помещены в общий
  контейнер сайта с боковыми полями. На узком экране фото располагается
  под сведениями.
- **Проверки.** Сборка, типы, форматирование, 7 модульных и 4 целевых
  браузерных теста. Проверены границы обеих панелей на «Контактах»,
  сохранённый предпросмотр и компоновка «О проекте».
- **Материалы.** [Правило UI-050](../docs/CLIENT_UI_KIT.md#ui-050--2026-12-21--список-магазинов-с-фото-справа).

### Ширина сведений о магазинах на больших экранах (UI-050)

- **Дата завершения.** 2026-12-21.
- **Результат.** Адрес, телефон, расписание и карты занимают до 480 px.
  На широких экранах текст начинается по внутреннему краю общего контейнера.
  Панели и фото по-прежнему занимают всю ширину страницы.
- **Проверки.** Сборка, типы, форматирование, 7 модульных тестов и целевые
  браузерные сценарии контактов и предпросмотра. UI Design Guard проверил
  ширины до 2560 px, карту с клавиатуры и случай без фото.
- **Материалы.** [Правило UI-050](../docs/CLIENT_UI_KIT.md#ui-050--2026-12-21--список-магазинов-с-фото-справа).

### Компоновка контактов магазинов по образцу «О проекте» (UI-050)

- **Дата завершения.** 2026-12-21.
- **Результат.** Каждый магазин занимает всю ширину страницы. Сведения слева на
  бежевой панели, фото заполняет соседнюю панель. При ширине до 900 px панели
  складываются. `MediaSplit` используется в блоках «О проекте» и «Наши магазины».
- **Проверки.** Сборка, типы, форматирование, 7 модульных тестов и браузерные
  сценарии контактов и предпросмотра. Сверены две страницы на девяти ширинах,
  исходная высота блока «О проекте» и открытие карт с клавиатуры.
  UI Design Guard проверил раскладку.
- **Материалы.** [Правило UI-050](../docs/CLIENT_UI_KIT.md#ui-050--2026-12-21--список-магазинов-с-фото-справа).

### Список магазинов с фото справа (UI-050)

- **Дата завершения.** 2026-12-21.
- **Результат.** Магазины расположены друг под другом. Фото стоит справа от
  сведений при ширине свыше 640 px и под ними на узком экране. При отсутствии
  или ошибке загрузки фото сведения занимают всю ширину.
- **Проверки.** Сборка, типы, форматирование, 7 модульных и 22 браузерных теста.
  Проверены два магазина, ошибка загрузки фото, клавиатурное открытие карты,
  сохранённый предпросмотр и семь ширин на локальной странице «Контакты».
  UI Design Guard проверил раскладку и обнаружил сбой ранней загрузки фото,
  который исправлен и перепроверен в браузере.
- **Материалы.** [Правило UI-050](../docs/CLIENT_UI_KIT.md#ui-050--2026-12-21--список-магазинов-с-фото-справа).

### Светлые секции витрины без внешних границ (UI-049)

- **Дата завершения.** 2026-12-21.
- **Результат.** Общий класс `.section--soft` задаёт только фон для блока магазинов,
  витрины материалов, формы сотрудничества, карусели брендов и бегущей строки.
  На стыке с подвалом остаётся его разделитель.
- **Проверки.** Сборка, типы, форматирование, 7 модульных и 32 браузерных теста.
  Проверены фон и границы на пяти ширинах от 320 до 1280 px. UI Design Guard принял
  изменение.
- **Ограничения проверок.** Тест анимации гармошки на `/about` дважды завершился
  ошибкой при переключении режима уменьшенного движения.
- **Материалы.** [Правило UI-049](../docs/CLIENT_UI_KIT.md#ui-049--2026-12-21--светлые-секции-без-внешних-границ).

### TASK-C015 — Компоновка окна «Часы работы»

- **Дата завершения.** 2026-12-21.
- **Результат.** Диалог расписания сохранил ширину до 672 px. Заголовок,
  кнопка закрытия и нижние действия остаются видимыми при прокрутке расписания.
- **Проверки.** Сборка, lint, форматирование, 370 модульных и 3 целевых
  браузерных теста. Проверены ширины 320–1280 px, длинное название магазина
  и прокрутка до последнего дня на 320×400 px. UI Design Guard принял результат.

### TASK-C014 — Ширина и прокрутка окна магазина

- **Дата завершения.** 2026-12-21.
- **Результат.** Окно добавления и редактирования магазина использует ширину
  до 768 px по образцу редактора страниц. Заголовок и нижние действия расположены
  вне прокручиваемой области. На узком экране поля выстраиваются в одну колонку.
- **Проверки.** Сборка, lint, форматирование, 370 модульных и 3 целевых
  браузерных теста. Проверены ширины 320–1280 px, положение кнопок и заголовка
  на 320×400 px, вложенный просмотр фото и возврат фокуса. UI Design Guard
  не выявил блокирующих замечаний. Обновлённое окно открыто в локальной админке.

### TASK-C013 — Единое оформление вкладки «Магазины»

- **Дата завершения.** 2026-12-21.
- **Результат.** «Магазины» используют общую верхнюю строку раздела «Контент»
  с заголовком и кнопкой «Добавить магазин». Список выровнен по краям этой
  строки. Магазины разделены линиями, на узком экране действия расположены
  под адресом и телефоном.
- **Проверки.** Сборка, lint, форматирование, 370 модульных и 57 целевых
  браузерных тестов. Проверены выравнивание на ширинах 320–2560 px,
  переключение вкладок с клавиатуры, доступность и редактирование магазина.
  UI Design Guard не выявил блокирующих замечаний.
- **Полный прогон Admin.** 820 из 825 тестов прошли. Четыре расхождения
  со скриншотами товаров, ролей, разрешений и настроек, а также сбой
  теста опроса уведомлений воспроизвелись на версии до изменений.
- **Материалы.** [Рабочая область контента](../docs/CONTENT_WORKSPACE_UX.md#общее-оформление-и-магазины-task-c004).

### TASK-C012 — Фото и карты магазинов

- **Дата завершения.** 2026-12-21.
- **Результат.** В «Контент → Магазины» можно выбрать одно фото из медиатеки
  и настроить до трёх виджетов на магазин. Витрина показывает фото, адрес и расписание
  опубликованной точки. Карта Яндекс, 2ГИС или Google открывается по кнопке.
  Сервер принимает только ссылки для встраивания с разрешённым доменом и путём.
- **Проверки.** Миграция и откат на отдельной PostgreSQL, 11 PostgreSQL-тестов,
  целевые PHPUnit, PHPStan, Pint, сборки и типы Admin и Client,
  OpenAPI v36.0, браузерные сценарии редактирования магазина и «Контактов»,
  адаптивность на ширинах 320–1280 px, axe и UI Design Guard.
- **Ограничения проверок.** Браузерные тесты подменяют ответы виджетов. В полном
  прогоне контентных страниц и SSR прошли 18 сценариев из 19. Существующий тест
  быстрого переключения гармошки при уменьшенном движении проходит нестабильно.
- **Материалы.** [Контракт](../docs/API.md#магазины-и-часы-работы),
  [схема](../docs/DATABASE.md#stores),
  [редактор](../docs/CONTENT_WORKSPACE_UX.md#общее-оформление-и-магазины-task-c004).

### TASK-C011 — Блок «Гармошка» на контентных страницах

- **Дата завершения.** 2026-12-17.
- **Результат.** Редактор добавляет и упорядочивает отдельные блоки «Гармошка».
  У каждого блока необязательный общий заголовок и до двадцати разделов с
  форматированным текстом. Витрина и сохранённый предпросмотр показывают
  раскрывающиеся разделы с клавиатурным управлением. Содержимое доступно в SSR.
  Публикация выполняется отдельно, миграций БД нет.
- **Проверки.** Сборки Admin и Client, проверки типов, 370 модульных тестов
  Admin, 16 целевых браузерных сценариев Admin и 13 Client, PHPUnit
  (1069 прошли, 12 пропущены), PHPStan, Pint и OpenAPI v35.0.
- **Ограничения проверок.** Аудит Composer сообщил о 51 бюллетене безопасности
  для 12 существующих зависимостей. Проверка документации указала на три
  битые ссылки в исторических записях. После успешного выполнения всех целевых
  сценариев Playwright зависло завершение тестовых серверов Windows.
- **UI Design Guard.** Проверены пять ширин от 320 до 1280 px, длинные
  заголовки, клавиатура и возврат фокуса после удаления. На узкой панели
  заголовок раздела занимает отдельную строку. Сохраняется известное
  замечание к контрасту активной кнопки общего редактора текста.
- **Уточнение от 2026-12-17 (UI-048).** На витрине и в предпросмотре разделы
  открываются и закрываются плавно за 350 мс. Ссылки закрывающегося раздела
  сразу пропускаются при Tab. Уменьшенное движение сохраняет мгновенное
  переключение. Прошли сборка Client, проверка типов, 14 браузерных сценариев
  Chromium и целевой сценарий в Firefox и WebKit. Независимое UI-ревью
  прошло на пяти ширинах.
- **Материалы.** [Редактор контента](../docs/CONTENT_WORKSPACE_UX.md#реализованный-редактор-блоков-task-c003),
  [настройки блока в Admin](../frontend/admin/src/features/pages/components/AccordionBlockEditor.vue),
  [вывод блока на витрине](../frontend/client/app/features/content/components/AccordionBlock.vue),
  [правила витрины](../docs/CLIENT_UI_KIT.md#гармошка-на-контентных-страницах),
  [порядок выпуска](../docs/OPENAPI_MIGRATION_PLAN.md#v350--гармошка-в-редакторе-страниц).

### TASK-C010 — Форматирование текстовых блоков страниц

- **Дата завершения.** 2026-12-17.
- **Результат.** Блок «Текст» использует редактор юридических документов
  с заголовками, списками, ссылками и выравниванием. Форматирование сохраняется
  в черновике, видно в Nuxt-предпросмотре и переносится на витрину при публикации.
  Старый текст открывается с переносами строк. Миграция БД не требуется.
- **Проверки.** Сборки Admin и Client, 370 модульных тестов Admin, 48 целевых
  сценариев Admin Playwright, 24 сценария Client Playwright, 25 тестов Laravel
  на SQLite, PHPStan, Pint и OpenAPI. Редактор открыт на локальной странице
  «Правовая информация».
- **Полный прогон Admin.** 817 из 823 сценариев прошли. Четыре расхождения
  эталонных снимков и сбой сценария уведомлений воспроизвелись на исходном
  коде. Сценарий выбора логотипа после таймаута прошёл отдельно. Проверка
  репозитория выявила три ссылки на ранее удалённые файлы в исторических записях.
- **UI Design Guard.** Проверены пять ширин, клавиатура, блокировка при
  сохранении и повтор после ошибки. Активная кнопка H2 использует утверждённую
  пару цветов с контрастом 2,4:1.
- **Уточнение от 2026-12-17.** В «Контенте» и «Настройках» фокус области
  ввода отображает общую рамку поля 1 px с мягкой подсветкой. Панель
  форматирования и поле ссылки показывают собственный фокус. Сборка,
  ESLint, Prettier, 370 модульных и 24 целевых сценария Playwright прошли.
  UI Design Guard проверил оба редактора на пяти ширинах, Tab, Escape и
  режим повышенной контрастности. В полном прогоне прошли 817 из 824
  сценариев. Повторились четыре расхождения снимков и сбой уведомлений.
  Два сценария, прерванные таймаутами, прошли при отдельном запуске.
- **Материалы.** [Редактор контента](../docs/CONTENT_WORKSPACE_UX.md#реализованный-редактор-блоков-task-c003),
  [настройки блока в Admin](../frontend/admin/src/features/pages/components/BlockSettings.vue),
  [вывод блока на витрине](../frontend/client/app/features/content/components/PageBlocks.vue),
  [контракт и порядок выпуска](../docs/OPENAPI_MIGRATION_PLAN.md#v340--форматирование-текстовых-блоков).

### TASK-C009 — Рекламная подборка существующих товаров

- **Дата завершения.** 2026-12-17.
- **Результат.** Менеджер добавляет существующие товары из поиска и меняет их
  порядок во вкладках. До девяти позиций на вкладку. Редактор сохраняет
  идентификаторы товаров. Витрина и сохранённый предпросмотр показывают
  актуальные данные товаров в общей сетке каталога со скрытой строкой наличия.
  Название, фото, бренд, категория, цена, ссылка и корзина работают с исходным
  товаром. Старые позиции с привязкой используют данные каталога. Позиции без
  привязки можно заменить в редакторе. Миграция БД не требуется.
- **Проверки.** 20 целевых backend-тестов, PHPStan, Pint и OpenAPI v33.0.
  Сборки Admin и Client, проверки типов и форматирования, 12 сценариев
  Playwright для Admin и 55 для Client. UI Design Guard проверил пять ширин,
  общую сетку, выравнивание цен и работу поиска с клавиатуры.
- **Уточнение от 2026-12-17.** Окно выбора показывает состав текущей вкладки
  с фотографиями, SKU и счётчиком мест. Список обновляется после добавления.
  Товары из подборки выделены в поиске отметкой «Добавлен». Проверены реальная
  вкладка «Новинки», сборка Admin, ESLint, Prettier, 370 модульных тестов и
  12 сценариев Playwright на production-сборке с тестовыми ответами API.
  UI Design Guard проверил пять ширин, axe, добавление до лимита, повторную
  загрузку и возврат фокуса.
- **Материалы.** [Редактор контента](../docs/CONTENT_WORKSPACE_UX.md#блок-каталог),
  [общие карточки](../frontend/client/app/features/product/components/ProductCard.vue),
  [контракт и порядок выпуска](../docs/OPENAPI_MIGRATION_PLAN.md#v330--подборка-существующих-товаров).

### TASK-C008 — Товарные карточки и корзина в мини-каталоге

Текущая модель подборки описана в [TASK-C009](#task-c009--рекламная-подборка-существующих-товаров).

- **Дата завершения.** 2026-12-16.
- **Результат.** Мини-каталог использует общую сетку товарных карточек. Цены
  выровнены в каждом ряду. Фото и название привязанной карточки открывают
  страницу товара, кнопка «В корзину +» добавляет одну единицу по текущей цене.
  Рекламные название, фото и текст цены сохраняются в блоке. Строка наличия
  в мини-каталоге скрыта. Старые карточки привязываются через редактор без
  замены рекламных данных. Миграция БД не требуется.
- **Проверки.** 1 078 backend-тестов с 12 пропусками, PHPStan, Pint и
  совместимость OpenAPI v32.7. Admin build, lint и 12 сценариев Playwright.
  Client build, typecheck, форматирование и Playwright для мини-каталога,
  предпросмотра, основных карточек и корзины. UI Design Guard проверил
  пять ширин, клавиатуру, касание и axe.
- **Материалы.** [Общая карточка](../frontend/client/app/features/product/components/ProductCard.vue),
  [настройки блока](../docs/CONTENT_WORKSPACE_UX.md#блок-каталог),
  [контракт и порядок выпуска](../docs/OPENAPI_MIGRATION_PLAN.md#v327--товарные-действия-в-мини-каталоге).

### TASK-C007 — Рекламный мини-каталог в блоке «Каталог»

- **Дата завершения.** 2026-12-16.
- **Результат.** Менеджер задаёт названия и порядок вкладок, подбирает и редактирует
  до девяти карточек в каждой. При выборе сохраняются название, цена и отдельная
  копия фотографии. Витрина и защищённый предпросмотр показывают заполненные
  вкладки из соответствующей версии страницы. Старый блок сохраняет заголовок
  и описание, его вкладки настраивает менеджер. Миграция БД не требуется.
- **Проверки.** Сборка, lint, 368 unit-тестов и 11 сценариев Chromium в Admin.
  Сборка, проверка типов, форматирование, 7 unit-тестов и 50 сценариев Chromium
  на витрине, включая 16 сценариев основного `/catalog`. Полный backend-прогон
  завершился без ошибок (1 077 тестов, 12 пропусков), прошли PHPStan, Pint,
  проверка маршрутов OpenAPI v32.6 и обратной совместимости. UI Design Guard
  проверил пять ширин, клавиатуру, прокрутку диалога и axe.
- **Материалы.** [Редактор контента](../docs/CONTENT_WORKSPACE_UX.md#блок-каталог),
  [контракт и порядок выпуска](../docs/OPENAPI_MIGRATION_PLAN.md#v326--мини-каталог-в-контенте-страниц),
  [редактор вкладок](../frontend/admin/src/features/pages/components/MiniCatalogEditor.vue),
  [витрина](../frontend/client/app/features/content/components/MiniCatalog.vue),
  [копирование карточки](../backend/app/Services/ContentCatalogSnapshotService.php).

### Цвет логотипов в карусели брендов

- **Дата завершения.** 2026-12-16.
- **Результат.** Логотипы в карусели отображаются в оттенках серого. При наведении
  и клавиатурном фокусе выбранный логотип возвращается к исходным цветам.
- **Проверки.** Сборка, typecheck, Prettier и профильный сценарий Playwright.
  Независимый UI Design Guard проверил пять ширин, наведение, клавиатуру,
  касание, уменьшенное движение и axe на локальной витрине.
- **Материалы.** [Правило UI-046](../docs/CLIENT_UI_KIT.md#ui-046--2026-12-16--карусель-брендов-на-главной),
  [сценарии Playwright](../frontend/client/e2e/home-brand-carousel.spec.ts).

### Высота верхнего ряда категорий каталога

- **Дата завершения.** 2026-12-16.
- **Результат.** Верхний ряд категорий в одну строку стал на 12 px ниже.
  На открытом каталоге высота составила 64,5 px до и после закрепления под шапкой.
- **Проверки.** Сборка, проверка типов, форматирование, 24 сценария Playwright и
  независимый UI Design Guard.
- **Материалы.** [Правило UI-047](../docs/CLIENT_UI_KIT.md#ui-047--2026-12-16--высота-верхнего-ряда-категорий),
  [тест закрепления](../frontend/client/e2e/catalog-sticky-categories.spec.ts).

### Карусель брендов на главной

- **Дата завершения.** 2026-12-16.
- **Результат.** Бегущая строка на главной показывает логотипы активных брендов из
  алфавитного меню. По уточнению владельца выборка использует переключатель
  «В алфавитном меню» и наличие изображения независимо от товаров и категорий.
  Логотипы ведут на страницы брендов. Прокрутка не прерывается
  при короткой выборке. Доступны пауза и ручной просмотр.
- **Проверки.** Сборка, typecheck, Prettier, 7 модульных и 29 браузерных
  сценариев, совместимость OpenAPI и 40 целевых проверок Laravel на SQLite
  с одним пропуском. Независимый UI Design Guard проверил пять ширин, SSR,
  клавиатуру, касание, reduced motion и axe. На локальной витрине прошёл
  переход по логотипу Kerama Marazzi с данными PostgreSQL.
- **Материалы.** [Правило UI-046](../docs/CLIENT_UI_KIT.md#ui-046--2026-12-16--карусель-брендов-на-главной),
  [контракт](../docs/API.md#v325), [сценарии Playwright](../frontend/client/e2e/home-brand-carousel.spec.ts).

### Нижняя граница верхней контактной полосы

- **Дата завершения.** 2026-12-16.
- **Результат.** У верхней полосы с контактами убрана нижняя граница.
- **Проверки.** Сборка, проверка типов, 10 сценариев Playwright и независимый UI Design Guard.
- **Материалы.** [Правило UI-045](../docs/CLIENT_UI_KIT.md#ui-045--2026-12-16--верхняя-контактная-полоса),
  [тест контактной полосы](../frontend/client/e2e/phone-mask.spec.ts).

### Минимальная высота шапки витрины

- **Дата завершения.** 2026-12-16.
- **Результат.** Общая шапка витрины и предпросмотра занимает от 64 px вместе с нижней
  границей. При переносе пунктов навигации высота увеличивается по содержимому.
- **Проверки.** Сборка, проверка типов, форматирование изменённых файлов и 29 сценариев
  Playwright. UI Design Guard проверил шапку на ширинах 320–1280 px и положение меню
  при переполненной навигации.
- **Материалы.** [Правило UI-044](../docs/CLIENT_UI_KIT.md#ui-044--2026-12-16--минимальная-высота-шапки),
  [тест шапки](../frontend/client/e2e/header-menu-placement.spec.ts).

### TASK-A133 — Контракт пагинации публичного каталога

- **Дата завершения.** 2026-12-11.
- **Результат.** OpenAPI v32.4 описывает `links` и `meta` ответа `GET /catalog`.
  Витрина вычисляет «Показать ещё» по `meta.per_page` последнего ответа.
- **Проверки.** Redocly принял реальные ответы Laravel для первой, последней и
  пустой страниц, страницы за пределами выдачи и окна ссылок с многоточием. Ответ без
  `per_page` отклонён. Прошли проверка совместимости OpenAPI, 98 целевых тестов
  PostgreSQL, полный прогон SQLite с 12 условными пропусками, Pint, PHPStan
  и проверка архитектуры. Прошли сборка, typecheck, Prettier, 7 модульных тестов
  и 5 сценариев догрузки. При `per_page=10` SSR показал «Показано 10 из 27» и
  «Показать ещё 7» со ссылкой на страницу 3. После догрузки счётчик показал 17 из 27.
  UI Design Guard проверил пять ширин, клавиатуру, переход без JavaScript и axe.
- **Ограничения проверки.** В полном прогоне Chromium прошли 299 из 300 сценариев.
  Нестабильный сценарий цветового фильтра воспроизведён на исходной сборке, как и
  сдвиг прокрутки при 1280 px с обычной анимацией и `aria-current="page"` на соседних
  ссылках. Проверка репозитория отметила четыре недоступные цели ссылок в прежних
  отчётах.
- **Материалы.** [Публичный каталог API](../docs/API.md#публичный-каталог),
  [контракт OpenAPI](../docs/openapi.json),
  [догрузка](../frontend/client/app/features/catalog/composables/useCatalogLoadMore.ts),
  [тест Laravel](../backend/tests/Feature/Api/PublicCatalogPaginationTest.php),
  [сценарии Playwright](../frontend/client/e2e/catalog-load-more.spec.ts).

### TASK-A132 — Отмена устаревшего запроса карточки товара

- **Дата завершения.** 2026-12-11.
- **Результат.** Карточка передаёт `AbortSignal` от `useAsyncData` через сервис товара
  в `$fetch`. При быстрой смене товара браузер отменяет незавершённый запрос. Поздний
  ответ не подменяет текущую карточку, а при возврате прежний товар загружается заново.
- **Проверки.** На Nuxt 4.6.4 прошли сборка, typecheck, Prettier, 7 модульных тестов и
  111 из 112 сценариев Chromium, включая отмену, SSR, ошибки 404/503 и повторную
  загрузку. До исправления регрессионный сценарий не получал событие отмены.
  UI Design Guard проверил карточку на пяти ширинах и экран 503 на мобильном и десктопе.
- **Ограничения проверки.** Переполнение страницы коллекции при 320 px воспроизведено
  на `HEAD` с той же версией Nuxt. Проверка репозитория отметила четыре отсутствующие
  цели ссылок в прежних отчётах.
- **Материалы.** [Страница товара](../frontend/client/app/pages/products/%5Bslug%5D.vue),
  [сервис товаров](../frontend/client/app/features/product/services/products.ts),
  [сценарий Playwright](../frontend/client/e2e/product-pages.spec.ts),
  [документация Client](../frontend/client/README.md#product-pages-and-cart).

### TASK-A131 — Состояние фильтра наличия для in_stock=0

- **Дата завершения.** 2026-12-11.
- **Результат.** При `in_stock=0` переключатель «В наличии» выключен, метка скрыта
  и выдача включает товары без остатка. При `in_stock=1` переключатель и метка
  активны, а выдача ограничена товарами в наличии. Используется действующий контракт API.
- **Проверки.** Прошли сборка, typecheck, Prettier, 7 модульных тестов и новый сценарий
  Chromium для SSR, прямых ссылок, клиентской навигации и возврата назад. Поведение API
  для обоих значений подтверждено на Laravel с изолированной SQLite. Независимый
  UI Design Guard проверил пять ширин от 320 до 1280 px, мобильную панель,
  клавиатуру, axe и гидратацию.
- **Ограничения проверки.** В расширенном прогоне прошли 93 из 94 сценариев.
  Сбой теста цветового фильтра воспроизведён на чистом `HEAD`. Проверка
  репозитория отметила четыре отсутствующие цели ссылок в прежних отчётах.
- **Материалы.** [Состояние метки](../frontend/client/app/features/catalog/composables/useCatalogAppliedFilters.ts),
  [сценарий Playwright](../frontend/client/e2e/catalog-filter-controls.spec.ts),
  [правило UI-kit](../docs/CLIENT_UI_KIT.md#уточнение-controls-каталога--ui-040--2026-11-19).

### TASK-A130 — Статус SSR при неверных фильтрах каталога

- **Дата завершения.** 2026-12-10.
- **Результат.** SSR выдачи возвращает `422`, когда витрина отклоняет параметры
  фильтров в адресе или Laravel возвращает `422`. При недоступности выдачи SSR
  возвращает `503`. В обоих случаях сохраняются сообщение об ошибке и возможность
  восстановления, а документ получает `noindex,follow` и отдаётся без canonical.
- **Проверки.** Прошли сборка, typecheck, Prettier, 7 модульных тестов и 297 сценариев
  Chromium. С локальным Laravel подтверждены `200` для обычного URL и `422` для
  неверной сортировки и повторяющегося фильтра. UI Design Guard проверил ошибки
  и восстановление с клавиатуры на пяти контрольных ширинах.
- **Материалы.** [Контракт SSR](../frontend/client/README.md#seo-and-indexing),
  [HTTP-сценарии](../frontend/client/e2e/catalog.spec.ts),
  [проверки структурированных данных](../frontend/client/e2e/catalog-structured-data.spec.ts).

### TASK-A129 — Предметные типы товаров и каталога

- **Дата завершения.** 2026-12-10.
- **Результат.** Модуль товара определяет типы карточки и единицы продажи. Каталог
  определяет типы выдачи, а корзина и форматирование используют общую единицу продажи.
  CMS-блок и основной каталог загружают данные через сервис каталога и переиспользуют
  обработку товарных изображений из модуля товара. Сохранены параметры запросов
  и обработка категорий и отсутствующих изображений каждого сценария.
- **Проверки.** Typecheck, сборка Nuxt, Prettier, 7 модульных тестов и 62 сценария
  Chromium прошли. С локальным Laravel подтверждены SSR CMS-выдачи, основного каталога
  и карточки товара. Проверены пустая корзина в браузере и чтение по неизвестному
  токену. В изолированной SQLite прошли 57 тестов Laravel для каталога, товара
  и корзины, один тест Unicode `LOWER` для PostgreSQL пропущен.
- **Материалы.** [Архитектура Client](../docs/ARCHITECTURE.md#4-client),
  [сервис каталога](../frontend/client/app/features/catalog/services/catalog.ts).

### TASK-A128 — Профилирование запросов каталога в PostgreSQL

- **Дата завершения.** 2026-12-10.
- **Результат.** На PostgreSQL 17.9 с 200 000 синтетических товаров проверены 16 сценариев
  публичного API. Зафиксированы медианы SQL, планы и буферы выдачи, `COUNT`, навигации и
  вариантов фильтров. В исходном прогоне первые страницы потребовали 200–255 мс SQL, страницы
  5 000 — 872–1 145 мс при тех же 12 запросах. На странице 5 000 каждый SEO-подзапрос
  выполнился 120 000 раз. Варианты фильтров по крупному разделу заняли 1 046 мс.
- **Решение.** Три пробных индекса проверены только на стенде. Индекс категорий активных товаров
  снизил число обращений к буферам для общего `COUNT` с 10 660 до 252, для навигации —
  с 10 552 до 198. Индекс `price ASC` ускорил первую страницу по возрастанию цены и замедлил
  первую страницу по убыванию на 49–53%. Проверка на целевой нагрузке относится к
  [TASK-143](TODO.md#task-143--мониторинг).
- **Проверки.** Миграции с нуля в изолированной PostgreSQL, 1 015 проверенных планов, полные
  ответы API совпали между исходным, тремя пробными и повторным исходным прогоном.
  Целевые тесты каталога и OpenAPI на SQLite: 107 тестов, 627 проверок, один штатный пропуск.
- **Материалы.** [Отчёт и воспроизведение](../docs/TASK_A128_CATALOG_POSTGRES_2026-12-10.md),
  [сценарий замера](../scripts/benchmarks/public-catalog/run.ps1).

### TASK-A126 — Совместимое обновление tar в цепочке сборки Client

- **Дата завершения.** 2026-12-10.
- **Результат.** В ветке `@vercel/nft → @mapbox/node-pre-gyp` npm временно использует
  архив [коммита Mapbox с поддержкой `tar` 8](https://github.com/mapbox/node-pre-gyp/commit/02818a425caa5360d88b1ede9fee6cc0c32d72ca).
  Lock-файл закрепляет SHA-512 архива и версию `tar` 8.1.7.
- **Проверки.** Шаги Client CI прошли в локальном Linux-контейнере с Node 24.19.0
  и npm 11.17.0. Чистый `npm ci`, форматирование, Nuxt typecheck, 7 unit-тестов,
  SSR-сборка и 294 сценария Chromium прошли. `npm audit --omit=dev --audit-level=high`
  завершился с кодом 0. Осталось одно замечание уровня low для `minimatch`.
- **Распаковка.** `node-pre-gyp` распаковал тестовый `.tar.gz` из HTTP-потока и из
  локального файла. В обоих случаях 2 МиБ содержимого совпали побайтно сразу по
  завершении установки.
- **Материалы.** [Манифест](../frontend/client/package.json), [lock-файл](../frontend/client/package-lock.json),
  [аудит Client и условия снятия override](../docs/CI.md#аудит-зависимостей-client).

### TASK-A125 — Разделение SEO и интерфейса каталога

- **Дата завершения.** 2026-12-10.
- **Результат.** `useCatalogSeo` формирует и регистрирует title, description, Open Graph,
  canonical, robots и Schema.org JSON-LD для каталога и страниц категории, бренда и коллекции.
  Модуль принимает данные страницы, параметры и состояние текущего запроса выдачи.
  `CatalogPageBody` отвечает за композицию страницы, фильтры и пользовательские события.
- **Проверки.** Прошли проверка типов, сборка Nuxt, форматирование, 7 unit-тестов и
  294 сценария Chromium. Метаданные SSR и порядок товарных ссылок в HTML и JSON-LD сверены
  для четырёх типов страниц. Проверены пагинация и догрузка, фильтры, пустая выдача, ошибки,
  предпросмотр и обновление тегов при клиентской навигации.
- **UI Design Guard.** Независимая проверка на пяти ширинах от 320 до 1280 px охватила
  адаптивность, клавиатуру, восстановление фокуса, загрузку, пустую выдачу и повтор после
  ошибки. Новых замечаний нет. Axe воспроизвёл известный контраст заглушки фото 4,25:1.
- **Материалы.** [Модуль SEO](../frontend/client/app/features/catalog/composables/useCatalogSeo.ts),
  [сценарии JSON-LD](../frontend/client/e2e/catalog-structured-data.spec.ts),
  [правила JSON-LD](../frontend/client/README.md#catalog-structured-data).

### TASK-A124 — Облегчённая загрузка мобильных фильтров каталога

- **Дата завершения.** 2026-12-10.
- **Результат.** При смене категории или бренда мобильная панель запрашивает
  `GET /api/v1/catalog/filter-options`. Laravel вычисляет варианты фильтров и навигацию
  без выборки страницы товаров и формирования карточек. По «Применить» витрина
  загружает выдачу через `GET /api/v1/catalog`.
- **Замер.** PostgreSQL 17.9, 960 синтетических товаров, четыре категории, два бренда
  и две коллекции. Варианты и навигация совпали с `GET /api/v1/catalog?include_filters=1`
  при одинаковых параметрах. Полная выдача во всех трёх случаях содержала 24 карточки.

| Область черновика | SQL-запросы | JSON без сжатия, байт |
| --- | ---: | ---: |
| Категория с подкатегориями | 20 → 8 | 23 057 → 994 |
| Бренд | 17 → 7 | 22 669 → 761 |
| Коллекция в категории с подкатегориями | 22 → 10 | 23 548 → 919 |

- **Проверки.** Прошли 1 060 тестов SQLite с 12 условными пропусками, 97 тестов каталога
  на PostgreSQL, сборка и проверка типов Nuxt, 7 unit-тестов витрины, проверки формата,
  Pint, PHPStan, архитектурная проверка, Composer validate, валидация и проверка
  совместимости OpenAPI. В полном прогоне Chromium прошли 293 сценария, один тест
  ждал прежний URL. После обновления перехвата прошли все 25 повторных проверок
  каталога. Проверены смена категории и бренда, применение, отмена, сброс, ошибка,
  повтор и запоздалый ответ. Независимый UI Design Guard проверил пять ширин
  от 320 до 1280 px, загрузку, восстановление фокуса и доступность панели.
  `composer audit --locked` обнаружил CVE-2026-142610 в Laravel и CVE-2026-141398,
  CVE-2026-140253 в Carbon.
- **Материалы.** [Контракт](../docs/API.md#варианты-фильтров-каталога),
  [выпуск](../docs/OPENAPI_MIGRATION_PLAN.md#v323--варианты-мобильных-фильтров-каталога),
  [черновик](../frontend/client/app/features/catalog/composables/useCatalogDraftFilters.ts),
  [тест API](../backend/tests/Feature/Api/PublicCatalogFilterOptionsTest.php).

### TASK-A123 — Сокращение запросов sitemap и проверка лимита SSR

- **Дата завершения.** 2026-12-10.
- **Результат.** Nuxt получает адреса, данные публикации, robots и canonical через
  `GET /seo/sitemap`. Laravel читает пять источников одним SQL-запросом из одного снимка
  БД. Одновременные обращения в одном процессе Nitro делят один вызов API. Следующая
  генерация заново читает данные. При сбое источника витрина возвращает `503` без XML.
- **Замер sitemap.** Один процесс Nitro, Laravel с четырьмя рабочими процессами PHP,
  PostgreSQL 17.9, Redis 7.4 и синтетический каталог с 1 345 товарами. За одну генерацию
  число HTTP-вызовов снизилось с 61 до 1, SQL-запросов с 602 до 1. Медиана пяти замеров
  после прогрева снизилась с 3 601,4 до 67,4 мс, суммарное время SQL с 1 624,88 до
  18,31 мс. Все 1 373 пары `loc` и `lastmod` совпали на одной БД. Для замера полного
  старого обхода использовалось хранилище счётчика с областью в один HTTP-запрос.
- **Проверка лимита SSR.** Со штатным Redis-ограничителем старый одиночный sitemap
  получал `503` после upstream `429` на 61-м вызове. После изменения он получил
  `200` за один вызов. В смешанном прогоне по три запроса главной, каталога, карточки
  товара и контактов вместе с двумя sitemap дали 14 ответов `200` и использовали 43
  из 60 вызовов Laravel. Прямой 61-й публичный запрос получил `429` с `Retry-After`.
  Проверка фактического прокси, ожидаемой нагрузки и решение о бюджете SSR остаются
  в [TASK-A127](IN_PROGRESS.md#task-a127--бюджет-запросов-ssr-к-laravel).
- **Проверки.** Прошли 1 058 тестов SQLite с 12 условными пропусками, два целевых
  теста PostgreSQL, 292 сценария Chromium на первой рабочей сборке и 14 сценариев
  sitemap на итоговой. Проверены публикация и её снятие, `noindex`, alternate canonical,
  параллельное чтение, отказ и повтор. Прошли сборка, typecheck, unit-тесты витрины,
  Pint, PHPStan, архитектурная проверка, Composer validate и проверки OpenAPI.
  `composer audit --locked` обнаружил CVE-2026-142610 в Laravel и CVE-2026-141398,
  CVE-2026-140253 в Carbon.
- **Материалы.** [SQL-выборка](../backend/app/Queries/PublicSitemapQuery.php),
  [маршрут Nuxt](../frontend/client/server/routes/sitemap.xml.get.ts),
  [порядок выпуска](../docs/OPENAPI_MIGRATION_PLAN.md#v322--компактная-выборка-sitemap).

### TASK-A122 — Отзыв сессий при блокировке сотрудника

- **Дата завершения.** 2026-12-10
- **Результат.** Блокировка отзывает сессии сотрудника. Laravel удаляет его записи
  из штатной таблицы `sessions` и проверяет версию каждой предъявленной сессии.
  Старые cookie отклоняются при блокировке и после разблокировки. Новый вход
  создаёт действующую сессию. Изменение статуса и версии проходит в одной транзакции.
- **Проверки.** Прошли 1 056 тестов на SQLite с 12 условными пропусками, 965 feature-тестов
  и три конкурентных сценария на PostgreSQL 17.9. Проверены откат и повторное применение
  миграции, Composer validate, Pint, PHPStan, архитектура, валидация и совместимость OpenAPI.
  `composer audit --locked` обнаружил CVE-2026-142610 в Laravel и CVE-2026-141398,
  CVE-2026-140253 в Carbon.
- **Материалы.** [Сервис сотрудников](../backend/app/Services/AdminUserManagementService.php),
  [тесты реальных cookie](../backend/tests/Feature/Api/AdminUserManagementTest.php),
  [порядок выпуска](../docs/OPENAPI_MIGRATION_PLAN.md#v321--отзыв-сессий-при-блокировке-сотрудника).

### TASK-A121 — Защита последнего активного суперадминистратора

- **Дата завершения.** 2026-12-10
- **Результат.** При смене ролей, блокировке и удалении сотрудника сервис использует
  общую блокировку строки `super-admin` для операций, которые уменьшают число активных
  суперадминистраторов. До записи сервис проверяет, что останется активный сотрудник с этой
  ролью. Снятие роли с последнего активного суперадминистратора возвращает `422` с ошибкой
  `role_ids`.
- **Проверки.** На PostgreSQL прошли три конкурентных сценария и 18 профильных API-тестов
  после применения миграций в изолированных БД. На SQLite прошли 1 054 теста с 12
  условными пропусками. Проверки Pint, Larastan, архитектуры, валидации и совместимости
  OpenAPI прошли. Конкурентные сценарии подключены к CI и локальному runner.
- **Материалы.** [Сервис сотрудников](../backend/app/Services/AdminUserManagementService.php),
  [конкурентные тесты](../backend/tests/Integration/PostgresAdminUserConcurrencyTest.php),
  [API](../docs/API.md#сотрудники).

### TASK-A120 — Границы делегирования прав сотрудников

- **Дата завершения.** 2026-12-09
- **Результат.** Делегат с `admin-users.manage` управляет сотрудниками и назначает роли
  в пределах своих совокупных прав. В разделе «Сотрудники» защищены администраторы,
  суперадминистраторы, другие делегаты и собственная запись делегата. Laravel проверяет
  права и назначения внутри транзакции. Admin показывает действия и роли по ответу API
  и позволяет повторить загрузку справочника. Определениями ролей управляет отдельное
  право `roles.manage`.
- **Проверки.** Прошли 1 052 теста SQLite с 12 условными пропусками, 32 целевых теста
  PostgreSQL, 368 unit-тестов Admin и 24 целевых сценария Chromium. Прошли Pint, Larastan,
  архитектурная проверка, сборка Admin, ESLint, Prettier, валидация и проверка перехода
  OpenAPI v32.0. UI Design Guard проверил адаптивность на пяти ширинах и повтор загрузки
  с клавиатуры.
- **Ограничения.** Четыре различия визуальных эталонов Windows `/products`, `/roles`,
  `/permissions` и `/settings` воспроизводятся на исходном `b44522a`. Фактические снимки
  совпадают побайтно. UI Design Guard зафиксировал контраст зелёного бейджа статуса 2,48:1.
  Composer audit сообщает о Laravel CVE-2026-142610.
- **Материалы.** [Правило делегирования](../backend/app/Policies/EmployeeDelegation.php),
  [проверка записи](../backend/app/Services/AdminUserManagementService.php),
  [выборка для Admin](../backend/app/Queries/AdminUserQuery.php),
  [UI сотрудников](../frontend/admin/src/features/employees),
  [проверки API](../backend/tests/Feature/Api/AdminEmployeeDelegationTest.php),
  [браузерные проверки](../frontend/admin/e2e/teamAccess.spec.ts),
  [контракт](../docs/API.md#сотрудники), [выпуск](../docs/OPENAPI_MIGRATION_PLAN.md#v320--границы-делегирования-прав-сотрудников).

### TASK-A119 — Пагинация истории и комментариев в заказах и обращениях

- **Дата завершения.** 2026-12-09
- **Результат.** История статусов и внутренние комментарии листаются независимо,
  по 25 записей в хронологическом порядке. После записи карточка открывает страницу
  с ID комментария из ответа POST. При сбое обновления виден сохранённый текст и
  доступен повтор запроса страницы. Используются действующий API и существующие права.
- **Проверки.** Прошли 46 целевых сценариев Chromium, 368 unit-тестов, сборка Admin,
  ESLint, Prettier и валидация OpenAPI v31.1. На SQLite проверены 125 записей в каждом
  из четырёх API-списков, порядок при равных датах, доступ и добавление комментария.
  UI Design Guard принял карточки на ширинах 320, 640, 768, 1024 и 1280 px и проверил
  возврат фокуса после загрузки и повтора.
- **Ограничения.** В полном прогоне прошли 811 из 816 сценариев. Четыре различия
  визуальных эталонов `/products`, `/roles`, `/permissions` и `/settings` и сбой
  `notificationCounters.spec.ts` воспроизведены на исходном HEAD `c2c40eb`.
  Контраст утверждённого оформления сообщения об ошибке составляет 3,45:1 при
  пороге 4,5:1.
- **Материалы.** [Загрузка страниц](../frontend/admin/src/composables/useRecordActivity.ts),
  [общая секция UI](../frontend/admin/src/components/shared/AdminPaginatedSection.vue),
  [карточка заказа](../frontend/admin/src/features/orders/components/OrderDetails.vue),
  [карточка обращения](../frontend/admin/src/features/contacts/components/ContactDetails.vue),
  [браузерные сценарии](../frontend/admin/e2e/recordActivityPagination.spec.ts).

### TASK-A118 — Контраст текста ошибки и подсказки в диалоге категории

- **Дата завершения.** 2026-12-09
- **Результат.** После визуального сравнения владелец окончательно утвердил текущие
  цвета текста и фона ошибки и подсказки в диалоге «Характеристики» категории.
  Эти пары приняты как часть оформления Admin. Задача закрыта решением владельца.
- **Материалы.** [Решение по палитре](../docs/ADMIN_APPROVED_PALETTE_TESTS.md#диалог-характеристик-категории),
  [замеры axe](../docs/ADMIN_2026-12-03_AUDIT.md#проверки-и-результат).

### TASK-A117 — Стабильность браузерной проверки пагинации SEO-редиректов

- **Дата завершения.** 2026-12-09
- **Причина.** При автоматической прокрутке шапка сворачивалась, а позиция прокрутки списка
  менялась на 44 px после расчёта координат клика по кнопке «Следующая страница».
  В исходной трассировке браузер отправил только запрос первой страницы.
- **Результат.** Сценарий нажимает Enter на доступной кнопке первой страницы и проверяет
  номер второй страницы и длинный адрес в списке. Сохранены пять проверяемых ширин,
  два сканирования axe и проверка возврата фокуса из мобильного редактора.
- **Проверки.** В управляемом повторе клик по прежним координатам дал тот же таймаут,
  а Enter открыл вторую страницу при том же смещении. Все пять сценариев редиректов
  прошли на Windows с четырьмя воркерами и в полном прогоне Docker с шестью воркерами.
  Сборка Admin, ESLint, Prettier и проверка Markdown-ссылок прошли.
- **Ограничения.** В полном прогоне прошли 802 из 806 тестов. При отдельном повторе прошли
  `accessSalesContacts.spec.ts`, `page-seo.spec.ts` и `softFocus.spec.ts` в ранее упавших
  сценариях. В `notificationCounters.spec.ts` снова возник таймаут ожидания запроса списка
  заказов после клика по уведомлениям.
- **Материалы.** [Сценарий пагинации](../frontend/admin/e2e/seo-redirects.spec.ts),
  [аудит Admin](../docs/ADMIN_2026-12-03_AUDIT.md#проверки-и-результат).

### TASK-A116 — Сверка визуальных эталонов Admin

- **Дата завершения.** 2026-12-09
- **Результат.** На рабочей Windows просмотрены свежие снимки, их эталоны и diff для
  `/products`, `/roles`, `/permissions` и `/settings`. Различия ограничены рендерингом
  моноширинных SKU и кода права и региональным форматом подсказки нативного поля даты.
  Действующие платформенные эталоны и строгий порог 30 пикселей сохранены.
- **Проверки.** На `ac5e6da` штатный Windows job GitHub Actions прошёл 230 из 230 сценариев.
  В локальном Compose с образом `admin-e2e` и чистыми исходниками прошёл тот же набор,
  230 из 230 сценариев. На рабочей Windows прошли 226 из 230. Четыре actual PNG из
  полного прогона попиксельно совпали с actual PNG целевого прогона.
- **Материалы.** [Сверка эталонов и команда воспроизведения](../docs/CI.md#сверка-эталонов-на-рабочей-windows),
  [прогон Windows в GitHub Actions](https://github.com/Dennis-Job/AgatCeramic/actions/runs/48251122969/job/148121484233).

### TASK-A115 — Явный интерфейс компонента списка товаров

- **Дата завершения.** 2026-12-09
- **Результат.** Список, панель фильтров и меню сортировки получают типизированные свойства
  и сообщают о действиях типизированными событиями. `ProductsWorkspace` связывает компоненты
  с `useProductList`. Изменения фильтров обрабатываются в composable вместе с загрузкой,
  сортировкой и удалением. API и маршруты остались прежними.
- **Проверки.** Прошли ESLint, Prettier, проверка типов, сборка Admin и 368 модульных тестов.
  В Chromium прошли 69 из 70 сценариев, включая фильтры, сортировку, пагинацию, права,
  действия с товарами, axe и адаптивность. UI Design Guard дополнительно проверил 21 сценарий
  на исходной и изменённой сборках, блокирующих замечаний нет.
- **Визуальный эталон.** Расхождение Windows-снимка `/products` в области SKU относится
  к [TASK-A116](#task-a116--сверка-визуальных-эталонов-admin). Снимки исходной ревизии
  `ca6a14f` и изменённой сборки совпали попиксельно. Оба отличаются от эталона на 244 пикселя.
- **Файлы.** [Список](../frontend/admin/src/features/products/components/ProductList.vue),
  [фильтры](../frontend/admin/src/features/products/components/ProductListControls.vue),
  [сортировка](../frontend/admin/src/features/products/components/ProductSortMenu.vue),
  [рабочая область](../frontend/admin/src/features/products/components/ProductsWorkspace.vue),
  [состояние](../frontend/admin/src/features/products/composables/useProductList.ts),
  [модульные проверки](../frontend/admin/tests/catalogComponents.test.ts).

### TASK-A114 — Переиспользование загрузки статистики заказов и обращений

- **Дата завершения.** 2026-12-09
- **Результат.** Общий composable загружает статистику за выбранный месяц, обрабатывает ошибки
  и публикует только результат последнего запроса. При уходе со страницы он снимает подписку и
  игнорирует все незавершённые запросы. Доменные модули задают начальный месяц по Москве,
  выбирают API и сообщение об ошибке и подключают обновление по событиям уведомлений.
- **Проверки.** Прошли ESLint, Prettier, проверка типов, сборка Admin и 365 модульных тестов.
  В Chromium прошёл 71 профильный сценарий, включая быструю смену месяца с поздним ответом
  в обоих разделах, визуальные эталоны `/orders` и `/contacts` и сценарии уведомлений.
  Модульные тесты подтвердили мгновенную перезагрузку выбранного месяца по событию уведомлений.
  Проверки OpenAPI прошли.
- **Файлы.** [Загрузчик](../frontend/admin/src/composables/useMonthlyStatistics.ts),
  [заказы](../frontend/admin/src/features/orders/composables/useOrderStatistics.ts),
  [обращения](../frontend/admin/src/features/contacts/composables/useContactStatistics.ts),
  модульные тесты [заказов](../frontend/admin/tests/orderStatistics.test.ts),
  [обращений](../frontend/admin/tests/contactStatistics.test.ts) и
  [перехода к обращению из уведомления](../frontend/admin/tests/contactDeepLink.test.ts),
  [браузерный сценарий заказов](../frontend/admin/e2e/orders.spec.ts),
  [браузерный сценарий обращений](../frontend/admin/e2e/contactsMonthlyStatistics.spec.ts).

### TASK-A113 — Разделение сценариев рабочего места заказов

- **Дата завершения.** 2026-12-09
- **Результат.** `useOrdersWorkspace` координирует загрузку списка, выбор заказа и права.
  Список владеет фильтрами и пагинацией. Карточка публикует заказ, историю и комментарии
  после полной загрузки и отбрасывает запоздалые ответы. Регистрация оплаты хранит
  черновик и проверяет дату операции. Команды статуса, оплаты, комментариев и назначения
  используют общую обработку сохранения и ошибок. Обновление после записи сохраняет
  применённые фильтры, запрошенную страницу и незатронутые черновики.
- **Проверки.** Прошли ESLint, Prettier, проверка типов, сборка Admin и 364 модульных
  теста, включая два новых случая раздельных прав `orders.manage` и `payments.manage`.
  На финальной сборке прошли все 40 профильных сценариев Chromium, включая открытие карточки
  из уведомления. Четыре эталона `/orders` прошли. Независимый UI Design Guard принял список,
  карточку и историю на пяти ширинах после проверки клавиатуры и axe.
- **Расширенный прогон Chromium.** 799 из 805 сценариев прошли. Снимки `/products`,
  `/roles`, `/permissions` и `/settings` при сравнении с эталонами дали те же расхождения,
  что на исходной сборке. Сбой фонового опроса уведомлений повторился на исходной сборке
  трижды. Сценарий загрузки изображения вступительного блока получил `ERR_NO_BUFFER_SPACE`
  в полном прогоне и прошёл при отдельном запуске на обеих сборках.
- **Файлы.** [Координация](../frontend/admin/src/features/orders/composables/useOrdersWorkspace.ts),
  [список](../frontend/admin/src/features/orders/composables/useOrdersList.ts),
  [карточка](../frontend/admin/src/features/orders/composables/useOrderDetails.ts),
  [оплата](../frontend/admin/src/features/orders/composables/useOrderPayment.ts),
  [команды](../frontend/admin/src/features/orders/composables/useOrderCommands.ts),
  [тесты](../frontend/admin/tests/orderNotificationSelection.test.ts).

### TASK-A112 — Замер стоимости CSRF и проверки активности сотрудника

- **Дата завершения.** 2026-12-09
- **Результат.** На 60 чтениях бренда Chromium отправил 60 запросов приложения,
  PostgreSQL выполнил 420 SQL. На 60 последовательных записях текущий клиент
  отправил 60 CSRF GET и 60 PATCH, всего 900 SQL. В эксперименте с выданной ранее cookie
  те же 60 записей потребовали 60 PATCH и 720 SQL. Проверка активности добавляла
  один SQL-запрос на каждое защищённое действие.
- **Решение.** В однотипных сценариях сокращать число записей существующими пакетными
  методами. Текущий CSRF-поток сохраняет `401` при истечении и отзыве, при
  переиспользовании cookie в эксперименте сервер возвращал `419`. Проверку активности
  выполняет чтение с узла записи на каждом защищённом запросе.
- **Проверки.** Chromium и PostgreSQL 17.9 подтвердили статусы истёкшей и отозванной
  сессии, смену сотрудника и отказ заблокированному сотруднику. Снимки описания и аудита
  бренда до и после отклонённых записей совпали. Прошли 30 серверных тестов аутентификации,
  16 тестов HTTP-клиента, Pint и Prettier для файлов стенда.
- **Ограничения.** Время измерено на локальном стенде с SQL-сессиями и отдельными origin
  для страницы и API. Таблица результатов включает CORS OPTIONS отдельно.
- **Материалы.** [Отчёт и методика](../docs/ADMIN_2026-12-09_SESSION_BENCHMARK.md),
  [воспроизводимый запуск](../scripts/benchmarks/admin-session/run.ps1).

### TASK-A110 — Подтверждение личности при изменении учётных данных

- **Дата завершения.** 2026-12-08
- **Результат.** При смене email для входа или задании нового пароля в «Моём профиле»
  сотрудник вводит текущий пароль при каждом сохранении. Для редактирования имени
  подтверждение не требуется. Сервер сверяет пароль с актуальной записью под блокировкой
  и при ошибке отклоняет сохранение всего профиля. Запросы с подтверждением ограничены
  пятью в минуту на сотрудника. Смена email сохраняет сессию, смена пароля завершает все
  сессии и возвращает сотрудника на экран входа.
- **Проверки.** На SQLite прошли 1 045 тестов с 12 условными пропусками, на PostgreSQL
  17.9 — 25 целевых тестов профиля, аудита и OpenAPI. Прошли PHPStan, Pint,
  проверка архитектуры и валидация OpenAPI. В Admin прошли ESLint, Prettier, сборка,
  362 модульных теста и 15 целевых сценариев Chromium. UI Design Guard проверил
  клавиатурный фокус, загрузку, ошибку и повторное сохранение на ширинах 320, 640,
  768, 1024 и 1280 px. Блокирующих замечаний нет.
- **Ограничения.** Axe показал 3,75:1 у текста ошибки при пороге 4,5:1 для утверждённой
  пары цветов. [Палитра](../docs/ADMIN_APPROVED_PALETTE_TESTS.md#известные-контрастные-ограничения).
  Аудит Composer сообщил об отдельной уязвимости Laravel
  [CVE-2026-142610](https://github.com/advisories/GHSA-c25c-x5r7-2v5m).
- **Выпуск.** Реализовано локально. Выпустить API v31.0, затем сразу Admin.
  [Порядок перехода](../docs/OPENAPI_MIGRATION_PLAN.md#v310--подтверждение-смены-учётных-данных-admin).
- **Изменённые файлы.** Backend `AuthController.php`, `UpdateCurrentAdminProfileRequest.php`,
  `AppServiceProvider.php`, `AdminAuthenticationService.php`, `lang/ru/validation.php`,
  `routes/api/v1.php`, `AdminAuthenticationTest.php`, `ProfileAuditTest.php`,
  `OpenApiDocumentationTest.php`. Admin `ProfileWorkspace.vue`, `useProfileEditor.ts`,
  `services/auth.ts`, `stores/auth.ts`, `e2e/profile.spec.ts`. Документация `API.md`,
  `CURRENT_STATE.md`, `openapi.json`, `OPENAPI_MIGRATION_PLAN.md`, `TODO.md`, `DONE.md`.

### TASK-A109 — Компактная выдача списка заказов

- **Дата завершения.** 2026-12-08
- **Результат.** Список заказов и панель уведомлений Admin используют
  `GET /admin/order-summaries` с правом `orders.view`. Сортировка, фильтры,
  поиск и пагинация общие с прежней выдачей. Позиции, адрес, email и
  реквизиты оплаты загружаются при открытии карточки. Для существующих
  потребителей `GET /admin/orders` возвращает полные записи.
- **Замер.** На SQLite использованы 100 синтетических заказов с тремя позициями
  в каждом и одним общим ответственным. Сравнивались SQL-запросы за один HTTP-запрос
  и байты несжатого JSON на первой странице каждого размера.

  | Заказов на странице | SQL до → после | JSON, байт до → после |
  | ---: | ---: | ---: |
  | 5 | 6 → 5 | 11 539 → 4 392 |
  | 25 | 6 → 5 | 48 760 → 12 341 |
  | 100 | 6 → 5 | 191 392 → 45 428 |

  Дополнительный запрос в прежней выдаче читает позиции всех заказов страницы.
  PostgreSQL 17.9 показал такое же сокращение числа запросов.
- **Проверки.** Полный прогон SQLite завершился с 1 036 успешными тестами
  и 12 условными пропусками. На PostgreSQL 17.9 прошли 36 целевых тестов.
  Прошли PHPStan, Pint, архитектурная проверка, валидация OpenAPI и проверка
  обратной совместимости. В Admin прошли 362 unit-теста, ESLint, Prettier,
  проверка типов, сборка и 39 целевых сценариев Chromium, включая визуальные
  эталоны заказов и axe. UI Design Guard проверил список, карточку, панель
  уведомлений и состояния загрузки, пустой выдачи и ошибки.
  Сквозной Playwright-тест с Sanctum, Laravel, PostgreSQL и Redis подтвердил
  компактный ответ и работу карточки. В сценарии доступа к брендам обновлено
  ожидание перехода на `/403` и добавлен возврат на главную перед выходом.
- **Расширенный прогон Chromium.** Прошли 289 из 293 сценариев. Четыре
  расхождения с эталонами на `/products`, `/roles`, `/permissions` и
  `/settings` воспроизвелись на исходном `4432a30`.
- **Выпуск.** Сначала API, затем Admin. Миграций БД нет.
  [OpenAPI v30.7 и порядок отката](../docs/OPENAPI_MIGRATION_PLAN.md#v307--компактный-список-заказов-admin).
- **Файлы.** [Контроллер](../backend/app/Http/Controllers/Api/V1/Admin/OrderController.php),
  [выборка](../backend/app/Queries/OrderQuery.php),
  [ресурс строки](../backend/app/Http/Resources/AdminOrderSummaryResource.php),
  [маршрут](../backend/routes/api/v1/admin.php),
  [клиент списка](../frontend/admin/src/features/orders/services/orders.ts),
  [рабочая область](../frontend/admin/src/features/orders/composables/useOrdersWorkspace.ts),
  [типы заказов](../frontend/admin/src/features/orders/types/order.types.ts),
  [список](../frontend/admin/src/features/orders/components/OrdersList.vue),
  [карточка](../frontend/admin/src/features/orders/components/OrderDetails.vue),
  [уведомления](../frontend/admin/src/features/notifications/composables/useAdminNotifications.ts),
  [панель уведомлений](../frontend/admin/src/features/notifications/components/NotificationsWorkspace.vue),
  [тест API](../backend/tests/Feature/Api/AdminOrderWorkspaceTest.php),
  [браузерные проверки заказов](../frontend/admin/e2e/orders.spec.ts)
  и [уведомлений](../frontend/admin/e2e/contactNotifications.spec.ts),
  [сквозная проверка с реальным API](../frontend/admin/smoke/adminFullStack.spec.ts).

### Индикатор загрузки списка товаров

- **Дата завершения.** 2026-12-08
- **Результат.** При переходе к товарной выдаче, изменении фильтров,
  сортировке и нажатии «Показать ещё» появляется общий индикатор загрузки.
  Пока обновляется выдача, покупатель видит прежние карточки и может
  пользоваться фильтрами. Возврат из карточки восстанавливает прокрутку
  после получения списка.
- **Проверки.** Production-сборка Client, Nuxt typecheck, Prettier, 7 unit-тестов
  и 137 сценариев Chromium. Проверены задержанные ответы, применение мобильных
  фильтров, возврат из карточки, уменьшенное движение и ширины 320–1280 px.
- **Файлы.** Хост и состояние первого перехода
  ([app.vue](../frontend/client/app/app.vue), [useCatalogOpening](../frontend/client/app/composables/useCatalogOpening.ts)),
  общий [UiLoadingStatus](../frontend/client/app/components/ui/UiLoadingStatus.vue),
  подключение в [CatalogPageBody](../frontend/client/app/features/catalog/components/CatalogPageBody.vue)
  и CMS ([CatalogListing](../frontend/client/app/features/content/components/CatalogListing.vue),
  [PageBlocks](../frontend/client/app/features/content/components/PageBlocks.vue)),
  проверки [фильтров](../frontend/client/e2e/catalog-auto-filters.spec.ts),
  [мобильного применения](../frontend/client/e2e/catalog-mobile-draft.spec.ts)
  и [подгрузки](../frontend/client/e2e/catalog-load-more.spec.ts).
- **Правила интерфейса.** [Client UI-kit](../docs/CLIENT_UI_KIT.md#автоматическая-desktop-фильтрация--ui-037--2026-11-18).

### TASK-A108 — Защита правок товара при публикации и скрытии

- **Дата завершения.** 2026-12-08
- **Результат.** Публикация и скрытие передают только `is_active`. При несохранённых
  основных данных редактор предлагает сохранить их на шаге «Основное и продажа».
  Сохранение существующего товара передаёт изменённые поля. Новый товар сохраняется
  как черновик. Редактор отображает актуальные цену и остаток из ответа API.
- **Проверки.** Admin: ESLint, Prettier, TypeScript/Vite, 361 unit-тест и восемь целевых
  сценариев Chromium, включая ошибку, повтор и управление с клавиатуры.
  SQLite: 1 031 тест прошёл, 12 пропущены. На PostgreSQL 17.9 прошли 22 теста API,
  включая публикацию и скрытие после правок другого сотрудника. Проверены OpenAPI v30.6,
  пять тестов его инструментария и Pint для изменённого теста.
- **Полный Chromium-прогон.** Прошли 792 из 801 сценария. Пять сценариев очистки старой цены
  прошли повторно после обновления ожиданий для частичного запроса. Четыре снимка
  `/products`, `/roles`, `/permissions` и `/settings` расходятся с эталонами и побайтно
  совпадают с фактическими снимками исходной сборки `8015532`.
- **UI Design Guard.** Редактор принят после проверки ширин 320, 640, 768, 1024 и 1280 px.
  У утверждённой информационной подсказки контраст 2,58:1 при требовании 4,5:1.
- **Выпуск.** Обновление Admin использует действующий API и схему БД.
- **Материалы.** [Сценарий редактора](../docs/ADMIN_PRODUCTS_REDESIGN.md#публикация-и-скрытие-товара--2026-12-08),
  [контракт API](../docs/API.md#товары),
  [аудит контраста](../docs/ADMIN_2026-12-03_AUDIT.md#проверки-и-результат).
- **Файлы.** Admin: `ProductEditor.vue`, `useProductEditor.ts`, `useProductForm.ts`,
  `services/products.ts`. Тесты: `productVisibility.spec.ts`, `catalog.spec.ts`,
  `money-input.spec.ts`, `ProductManagementTest.php`. Документация: `API.md`,
  `ADMIN_PRODUCTS_REDESIGN.md`, `ADMIN_2026-12-03_AUDIT.md`, `TODO.md`, `DONE.md`.

### TASK-A107 — Обновление зависимостей тестового инструментария Admin

- **Дата завершения.** 2026-12-08
- **Результат.** Обновлены `@vue/test-utils` до `2.6.0` и `js-beautify` до `2.0.3`.
  В цепочке Vue Test Utils через `overrides` закреплены `glob@15.0.2` и
  `editorconfig@4.0.3`. Оба используют `minimatch@11.0.11`. Диапазоны, объявленные
  в `js-beautify@2.0.3`, пока не включают эти выпуски `glob` и `editorconfig`.
  После расширения диапазонов нужно проверить, можно ли убрать `overrides`.
- **Проверки.** Чистый `npm ci` на Windows и Linux с Node.js 24.19.0. Полный `npm audit`
  сократился с четырёх находок `moderate` до нуля. `npm audit --omit=dev` также показал
  ноль. Vitest прошёл 361 тест на каждой платформе. ESLint, Prettier и сборка прошли.
  Проверено применение `.editorconfig` при форматировании файлов в пути с пробелами.
  Файлы production-сборок до и после обновления совпали побайтно в одном Linux-окружении.
- **Chromium на Linux.** В полном прогоне прошли 792 из 794 сценариев. Отдельно прошли
  сценарий очистки характеристики с нестабильной проверкой контраста (три раза на каждой
  версии) и сценарий интерфейса индексации страниц после тайм-аута в полном прогоне.
- **Chromium на Windows.** В наборе `approvedPalette.spec.ts` и `adminBaseline.spec.ts`
  прошли 226 из 230 сценариев. Скриншоты `/products`, `/roles`, `/permissions` и `/settings`
  разошлись с эталонами и побайтно совпали со снимками на чистом `0f49cac`.
- **Материалы.** [Зависимости Admin](../frontend/admin/package.json),
  [lock-файл](../frontend/admin/package-lock.json),
  [исходный аудит](../docs/ADMIN_2026-12-03_AUDIT.md#безопасность).

### TASK-A106 — Облегчённые справочники для селекторов Admin

- **Дата завершения.** 2026-12-08
- **Результат.** Форма товара и фильтр списка получают `id` и `name` брендов одним
  запросом. Медиаселекторы ищут по названию или ID на сервере и догружают по 25 записей.
  Уже выбранные файлы отображаются при смене страницы и поискового запроса. Для бренда
  используются уже полученные логотип и PDF. Остальные сохранённые файлы при необходимости
  запрашиваются по ID. Рабочие области брендов и медиатеки получают полные записи
  с прежними правами доступа.
- **Замер.** На SQLite использованы наборы из 25 и 250 брендов и такого же числа
  изображений. У каждого бренда один логотип и один общий PDF. Замерены число HTTP-запросов,
  сумма байтов несжатых JSON-ответов и число SELECT к таблицам брендов и медиа,
  включая связи и подсчёт. Запросы авторизации и сессии из счётчика исключены.

  | Сценарий | Записей | HTTP до → после | JSON, байт до → после | SELECT до → после |
  | --- | ---: | ---: | ---: | ---: |
  | Справочник брендов | 25 | 1 → 1 | 24 987 → 901 | 4 → 1 |
  | Справочник брендов | 250 | 10 → 1 | 261 922 → 9 152 | 40 → 1 |
  | Первое открытие списка изображений | 25 | 1 → 1 | 9 526 → 9 559 | 2 → 2 |
  | Первое открытие списка изображений | 250 | 10 → 1 | 105 722 → 10 663 | 20 → 2 |

  Поиск с одним совпадением занял 960 байт и два SELECT в обоих наборах. Восстановление
  выбранного изображения по ID заняло 367 байт и один SELECT. Пустое поле изображения
  без открытого списка запросов не выполняет.
- **Проверки.** Backend: 1 029 тестов SQLite и 12 условных пропусков, 17 целевых тестов
  PostgreSQL 17.9, PHPStan, Pint, архитектурная проверка и совместимость OpenAPI v30.6.
  Admin: 361 unit-тест, сборка, ESLint, Prettier, пять целевых сценариев Chromium
  и десять независимых сценариев UI Design Guard на ширинах 320, 640, 768, 1024 и 1280 px.
- **Полный Chromium-прогон.** Прошли 788 из 794 сценариев. Четыре расходящихся с эталонами
  PNG побайтно совпали с результатом прогона исходной сборки. Тест пустой медиавыдачи
  прошёл после обновления ожидания, тест скачивания товаров на 1024 px прошёл отдельно
  после `ERR_NO_BUFFER_SPACE` в параллельном прогоне.
- **Выпуск.** Сначала обновить API, затем Admin. Миграций БД нет.
- **Материалы.** [Справочник брендов](../docs/API.md#бренды),
  [поиск медиа](../docs/API.md#медиатека),
  [выпуск и откат](../docs/OPENAPI_MIGRATION_PLAN.md#v306--справочники-для-селекторов-admin),
  [проверка справочника в товаре](../frontend/admin/e2e/productEditorLoading.spec.ts),
  [выбор изображения](../frontend/admin/e2e/categoryImages.spec.ts) и
  [выбор PDF](../frontend/admin/e2e/brandDocuments.spec.ts).
- **Файлы.** Backend: `BrandController.php`, `MediaController.php`, `ListMediaRequest.php`,
  `BrandOptionResource.php`, `BrandQuery.php`, `MediaQuery.php`, `routes/api/v1/admin.php`,
  `BrandManagementTest.php`, `MediaLibraryTest.php`.
  Admin: `UiSelect.vue`, `UI_KIT.md`, `BrandFormDialog.vue`, `BrandsWorkspace.vue`,
  `useBrandForm.ts`, `brands.ts`, `brand.types.ts`, `MediaImageEditor.vue`,
  `MediaOptionsSelect.vue`, `MediaReferenceField.vue`, `useMediaOptions.ts`, `media.ts`,
  `useProductCatalogOptions.ts`. Проверки Admin: `appearanceLogo.test.ts`,
  `adminBaselineApi.ts`, `appearance.spec.ts`, `brandDocuments.spec.ts`, `catalogApi.ts`,
  `categoryImages.spec.ts`, `content-blocks.spec.ts`, `page-intro.spec.ts`,
  `productEditorLoading.spec.ts`, `productFilterCounts.spec.ts`.
  Документация: `API.md`, `openapi.json`, `OPENAPI_MIGRATION_PLAN.md`,
  `ADMIN_2026-12-03_AUDIT.md`, `TODO.md`, `DONE.md`.

### TASK-A105 — Сокращение фоновых запросов уведомлений

- **Дата завершения.** 2026-12-07
- **Результат.** Шапка Admin получает счётчики одним запросом каждые 30 секунд.
  На странице `/notifications` загружается и обновляется список выбранного
  раздела. Успешная смена статуса сразу обновляет счётчики и открытый список.
  API проверяет `orders.view` и `contacts.view` отдельно.
- **Замер.** Вне страницы уведомлений при обоих правах число фоновых запросов
  сократилось с четырёх до двух в минуту на вкладку. В тесте Laravel с пятью
  новыми заказами по две позиции и пятью новыми обращениями всех типов размер
  несжатых JSON-ответов за цикл сократился с 7 015 до 34 байт, число SQL-запросов
  к таблицам заказов, обращений и позиций — с пяти до двух.
- **Проверки.** Backend: 1 025 тестов SQLite и 11 условных пропусков, 12 целевых
  тестов на PostgreSQL 17.9, PHPStan, Pint, архитектурная проверка и OpenAPI v30.5
  с проверкой обратной совместимости. Admin: 361 unit-тест, 13 целевых сценариев
  Chromium, сборка, ESLint, Prettier и независимый UI Design Guard на пяти ширинах.
- **Полный Chromium-прогон.** Прошли 786 из 791 сценария. Четыре сравнения
  скриншотов дали идентичные предыдущему прогону фактические PNG. Сценарий
  подсказки действий товара повторил прежний сбой.
- **Выпуск.** Сначала обновить API, затем Admin. Миграций БД нет.
- **Материалы.** [Контракт API](../docs/API.md#уведомления-admin),
  [выпуск и откат](../docs/OPENAPI_MIGRATION_PLAN.md#v305--счётчики-уведомлений-admin),
  [тест API и сравнение ответов](../backend/tests/Feature/Api/NotificationCountsTest.php),
  [браузерные проверки](../frontend/admin/e2e/notificationCounters.spec.ts).
- **Файлы.** Backend: `NotificationCountsController.php`, `OrderQuery.php`,
  `ContactRequestQuery.php`, `routes/api/v1/admin.php`, `NotificationCountsTest.php`.
  Admin: `useAdminNotifications.ts`, `notificationCounts.ts`,
  `NotificationsWorkspace.vue`, `contacts.ts`, `orders.ts`.
  Проверки Admin: `adminNotifications.test.ts`, `headerNotifications.test.ts`,
  `notificationCounters.spec.ts`, `contactNotifications.spec.ts`, `adminBaselineApi.ts`,
  `accessSalesContacts.spec.ts`, `contactsRedesign.spec.ts`, `navigation.spec.ts`,
  `orders.spec.ts`, `pageErrors.spec.ts`.
  Документация: `API.md`, `openapi.json`, `OPENAPI_MIGRATION_PLAN.md`,
  `CURRENT_STATE.md`, `UI_KIT.md`, `ADMIN_2026-12-03_AUDIT.md`, `TODO.md`, `DONE.md`.

### TASK-A104 — Пакетное изменение порядка фотографий товара

- **Дата завершения.** 2026-12-07
- **Результат.** Перенос в Admin отправляет один `PUT` с полным списком фотографий.
  Сервер проверяет список под блокировкой товара и сохраняет порядок, обложку и аудит
  одной транзакцией. Первая фотография становится обложкой. Admin берёт сохранённую
  галерею из ответа и обновляет миниатюру. При ошибке галерея сохраняет прежний вид.
  При последовательном переносе стрелками фокус остаётся на выбранной фотографии.
- **Проверки.** SQLite: 1 033 теста, 11 условных пропусков. PostgreSQL 17.9: 6 тестов
  API галереи и 29 сценариев конкуренции каталога, включая загрузку одновременно с переносом.
  Admin: 365 unit-тестов, 70 целевых сценариев Chromium, сборка, ESLint, Prettier и независимое
  UI-ревью на пяти ширинах. Пройдены PHPStan, Pint, архитектурная проверка, lint и проверка
  обратной совместимости OpenAPI v30.4. Проверка ссылок Markdown прошла.
- **Ограничения.** В полном прогоне Windows Chromium прошли 783 из 790 сценариев.
  Четыре сравнения скриншотов и сценарий подсказки действий товара также падают на чистом
  `56e8365`. Два сценария прошли отдельным повтором после сетевого сбоя Chromium и тайм-аута.
  UI-ревью подтвердило три ранее утверждённых исключения по контрасту.
  При выпуске сначала обновляется API, затем Admin.
- **Материалы.** [Контракт API](../docs/API.md#изображения-товаров),
  [выпуск и откат](../docs/OPENAPI_MIGRATION_PLAN.md#v304--пакетное-изменение-порядка-фотографий-товара),
  [сервис записи](../backend/app/Services/ProductImageManagementService.php),
  [сценарии Admin](../frontend/admin/e2e/productPhotos.spec.ts).

### TASK-A103 — Атомарное сохранение назначений категории

- **Дата завершения.** 2026-12-07
- **Результат.** Диалог Admin читает оба набора с общей ревизией и отправляет их одним `PUT`.
  Назначения групп, характеристики и запись аудита сохраняются в одной транзакции. При
  конфликте сервер возвращает `409`, а диалог предлагает заново открыть назначения.
  Прежние отдельные `PUT` продолжают работать по своему контракту.
- **Проверки.** По 11 тестов API на SQLite и PostgreSQL. Отказ после записи групп откатывает
  оба набора. Пройдены 28 конкурентных тестов каталога на PostgreSQL, включая четыре новых.
  Admin: 365 unit-тестов, 124 браузерных сценария, сборка, ESLint, Prettier и независимое
  UI-ревью на пяти ширинах. Backend: 1 019 тестов SQLite при 11 пропусках, PHPStan, Pint,
  архитектурная проверка и `composer validate --strict`. Проверена обратная совместимость
  OpenAPI v30.3.
- **Ограничения.** При выпуске сначала обновляется API, затем Admin. `composer audit --locked`
  выявил существующий CVE-2026-142610 в Laravel. UI-ревью подтвердило две ранее
  зафиксированные контрастные пары утверждённой палитры.
- **Материалы.** [Контракт назначений](../docs/API.md#категории),
  [сервис записи](../backend/app/Services/CategoryAttributeManagementService.php),
  [сценарии конкуренции](../backend/tests/Integration/PostgresCatalogConcurrencyTest.php).

### TASK-A101 — Стоимость проверки ссылок перед удалением медиа

- **Дата завершения.** 2026-12-07
- **Результат.** На PostgreSQL 17 проверена стоимость прямых ссылок, URL баннеров
  и JSON страниц. При отсутствии ссылок выполнено 10 запросов. На наборах
  с 507 и 2 007 страницами проверка читала около 5,15 и 20,60 МиБ при p95
  76 и 285 мс соответственно. Объединение прямых проверок экономило около 2 мс
  при промахе и замедляло раннее совпадение. Зафиксировано решение сохранить
  текущий поиск по ID и URL. Изменение схемы отложено до подтверждённой нагрузки.
- **Проверки.** 21 сценарий базового замера и 9 сравнений прямых проверок.
  PostgreSQL Feature: 66 тестов, включая OpenAPI. PostgreSQL Integration:
  5 сценариев конкурентной записи. PHP lint и Pint для скрипта замера.
- **Ограничения.** Данные синтетические. Время под конкурирующей нагрузкой
  не замерялось. В отчёте зафиксирована возможность записать устаревший URL
  после завершённого удаления.
- **Материалы.** [Отчёт, решение и воспроизведение](../docs/MEDIA_USAGE_2026-12-07.md).

### TASK-A100 — Планирование импорта групп товаров

- **Дата завершения.** 2026-12-04
- **Результат.** Подготовка справочников, проверка полей/ролей/состава и контроль
  пересечений разделены. Группы и товары читаются пакетами по 500 уникальных кодов/SKU,
  атрибуты — одним запросом. На PostgreSQL 17.11 для 501 обновляемой группы число SELECT
  снижено с 1004 до 6; планы старой и новой реализации совпали. Сохранены XLSX, порядок
  ошибок, SKU, индивидуальные характеристики и атомарное применение. Повторяющиеся ключи
  не разворачивают состав многократно; проверено планирование 5000 строк при лимите 128 МБ.
- **Проверки.** 19 целевых тестов, полный SQLite suite: 1023 tests, 11360 assertions,
  11 условных skips; PostgreSQL feature suite: 920 tests, 11008 assertions. Прошли Pint,
  PHPStan level 8, architecture guard, Composer validate, OpenAPI tests/lint/conventions
  и независимое code review без открытых замечаний. API и migrations не менялись.
- **Ограничения.** Полный SQLite suite выполнен с лимитом PHP 1 ГБ после OOM при 128 МБ.
  `composer audit --locked` сообщает одну существующую high-уязвимость Laravel
  `CVE-2026-142610`; зависимости не обновлялись. Hygiene отмечает только три исходные
  отсутствующие ссылки в `docs/CATALOG_2026-11-12.md`.
- **Материалы.** [План, файлы и замеры](../docs/superpowers/plans/2026-12-04-product-group-import-planning.md),
  [планирование импорта](../docs/QUEUE.md#планирование-импорта-групп-вариантов).

### Аудит витрины и точечный рефакторинг

- **Дата завершения.** 2026-12-03
- **Результат.** Проверены слои Nuxt, REST и CRUD, документация, запросы к публичному API и БД,
  безопасность корзины, заказа и предпросмотра. Сокращены запросы каталога и sitemap,
  запрещено кеширование ответов корзины и заказа, обновлены OpenAPI и зависимости.
- **Проверки.** Чистая установка, 7 модульных тестов, typecheck, Prettier, SSR build,
  286 сценариев Playwright, 170 целевых тестов PHPUnit на PostgreSQL 17.9,
  целевые тесты SQLite, lint и совместимость OpenAPI, независимое ревью интерфейса в Chromium.
  Ограничения замеров и оставшийся блокер аудита npm описаны в отчёте.
- **Материалы.** [Отчёт витрины](../docs/CLIENT_2026-12-03_AUDIT.md),
  [связанные задачи](TODO.md#поддерживаемость-и-производительность-витрины).

### Аудит Admin и точечный рефакторинг

- **Дата завершения.** 2026-12-03
- **Результат.** Проверены слои Admin, читаемость, документация, 186 операций
  OpenAPI, запросы к БД и серверные границы доступа. Защищено сохранение
  назначений категории, восстановлена локальная проверка ESLint, обновлены
  зависимости инструментария и документация Admin.
- **Проверки.** 363 теста Vitest, 31 сценарий Chromium по категориям, полный
  SQLite suite, 41 целевой тест PostgreSQL и независимое UI-ревью.
  Результат полного Playwright и повторов описан в отчёте.
- **Материалы.** [Отчёт Admin](../docs/ADMIN_2026-12-03_AUDIT.md) и
  [связанные задачи](TODO.md#поддерживаемость-и-производительность-admin).

### TASK-A099 — Пакетная проверка статусов в списке заказов

- **Дата завершения.** 2026-12-03
- **Результат.** `orders.view` проверяется до валидации. Проверка шести кодов
  статусов в штатном фильтре использует один SELECT вместо шести. Ошибки
  неизвестных кодов содержат `statuses.<индекс>` в `error.details`.
- **Проверки.** Регрессия числа запросов и адресных ошибок, существующие сценарии
  одиночного фильтра, дублей, неверного типа и сочетания `status` и `statuses`.
  Целевые тесты прошли на SQLite и PostgreSQL 17.
- **Материалы.** [Тест рабочего места заказов](../backend/tests/Feature/Api/AdminOrderWorkspaceTest.php),
  [аудит Admin](../docs/ADMIN_2026-12-03_AUDIT.md#изменения).

### Аудит backend и точечный рефакторинг

- **Дата завершения.** 2026-12-03
- **Результат.** Проверены границы backend, REST и CRUD, документация, запросы PostgreSQL
  и безопасность. Устранены повторные запросы определений фильтров, исключены чувствительные
  детали ошибок SQL из обычного журнала, закрыты восемь предупреждений Composer.
- **Проверки.** Composer, Pint, PHPStan, архитектурный guard, OpenAPI, SQLite и отдельные
  PostgreSQL Feature и Integration, доставка заданий через Redis. Результаты и открытые риски
  в [отчёте](../docs/BACKEND_2026-12-03_AUDIT.md).

### Рефакторинг Markdown-документации

- **Дата завершения.** 2026-12-03
- **Результат.** Унифицированы структура и оформление Markdown-документов. Записи в журналах
  задач получили единый формат, исторические проверки и ссылки сохранены. Справочники API, CI и
  UI-kit упорядочены по темам.
- **Проверки.** Штатная проверка ссылок и якорей, проверка структуры Markdown, Prettier,
  `git diff --check` и проверки контракта OpenAPI.
- **Материалы.** [Карта и правила оформления документации](../docs/DOCUMENTATION.md).

### Страницы ошибок витрины и админки

- **Дата завершения.** 2026-12-03
- **Результат.** Страницы ошибок витрины и админки. Витрина использует один экран для глобальных
  ошибок Nuxt и ошибок загрузки публичных страниц. У глобального экрана есть статическая шапка с
  названием магазина и локальное фото керамогранита. SSR сохраняет HTTP-статусы и `noindex`.
  Временные сбои загрузки можно повторить по тому же адресу.

  Админка показывает 404 для неизвестного адреса, 403 при отказе в доступе и состояние ошибки с
  повторной загрузкой при сбое запуска или рендера. При сбое перехода из открытого раздела
  диалог позволяет остаться и сохранить правки. Для обычной истёкшей сессии открывается страница
  входа.

- **Проверки.** Прошли сборки, проверка типов, форматирование, независимый UI Design Guard,
  проверки клавиатуры и axe. Подтверждены 16 HTTP-статусов витрины, `noindex` и JSON по запросу.
  Из 285 сценариев витрины один тест анимации прошёл при повторе. Админка прошла 361 unit-тест и
  782 браузерных сценария. Четыре расхождения Windows-снимков `/products`, `/roles`,
  `/permissions` и `/settings` воспроизводятся на исходном коммите с идентичными изображениями.
- **Изменённые файлы.**

  - **Admin.** `src/App.vue`, `src/router/index.ts`, `src/stores/auth.ts`,
    `src/views/PageErrorView.vue`, `e2e/pageErrors.spec.ts`, `e2e/navigation.spec.ts`,
    `e2e/catalog.spec.ts`, `e2e/productImport.spec.ts`, `e2e/seo-metadata.spec.ts`,
    `e2e/seo-redirects.spec.ts`.
  - **Client.** `app/error.vue`, `app/utils/pageError.ts`, `PageError.vue`, `UiButton.vue`,
    `CatalogPageBody.vue`, `ContentPageView.vue`, `LegalDocumentPage.vue`,
    `app/pages/index.vue`, `app/pages/[...legacyPath].vue`,
    `app/pages/{brand,category,products}/[slug].vue`, `app/pages/collection/[brand]/[slug].vue`,
    `e2e/error-pages.spec.ts`, `e2e/brand-pages.spec.ts`, `e2e/seo-redirects.spec.ts`.
  - **Документация.** `docs/CLIENT_UI_KIT.md`, `frontend/admin/src/components/shared/UI_KIT.md`,
    `tasks/DONE.md`.

- **Материалы.**

  - [Правила витрины](../docs/CLIENT_UI_KIT.md#страницы-ошибок).
  - [Ошибки в Admin UI-kit](../frontend/admin/src/components/shared/UI_KIT.md).

## Ноябрь 2026

### Анимация подчёркивания категорий

- **Дата завершения.** 2026-11-24
- **Результат.** UI-031: hover категорий использует ту же анимацию подчёркивания, что основная
  навигация: scaleX слева направо, уход к правому краю, 0.35 s / --ease-out. Общий `base.css`
  расширен вариантом `ui-hover-underline--text`; подключён в `UiNavigationDropdown.vue` и
  `CatalogCategories.vue`. Линия только под названием, выбранная остаётся после ухода указателя.
  Стрелка, gap и счётчик исключены. Актуализирован `docs/CLIENT_UI_KIT.md`; прежние потребители
  utility сохранены. Build/typecheck/scoped Prettier/diff-check и 19 E2E PASS. В
  production-preview с реальными данными проверены hover/leave/current и совпадение CSS
  duration, easing и transform-origin с шапкой. Независимый UI Design Guard PASS. Миграций,
  изменения API и коммита нет.

### Подчёркивание только названия выбранной категории

- **Дата завершения.** 2026-11-24
- **Результат.** UI-031: по уточнению владельца выбранная категория подчёркнута только по тексту
  названия, без стрелки, промежутка перед ней и счётчика. Изменены `UiNavigationDropdown.vue`,
  `CatalogCategories.vue` и правило в `docs/CLIENT_UI_KIT.md`; геометрия целей и keyboard focus
  сохранены. Build/typecheck/scoped Prettier, 9 профильных E2E и независимый UI Design Guard
  (код и свежий снимок выбранной «Сантехники») PASS. Dev client перезапущен для обновления CSS;
  HTTP каталога 200. Встроенная вкладка при перезагрузке получила таймаут, визуальная приёмка
  выполнена по production E2E-снимку. Миграций, изменения API и коммита нет.

### Тёплый градиент баннеров

- **Дата завершения.** 2026-11-24
- **Результат.** По замечанию владельца общий градиент баннеров получил тёплый светлый оттенок
  из 80% белого и 20% фона сайта. Изменены `PageIntro.vue` и UI-030. Build, typecheck, Prettier
  и 13 E2E прошли. Независимое UI-ревью проверило каталог и «О нас» на трёх ширинах. Контраст
  мелкого текста в каталоге выше 4,5:1. У подписи «О нас» при 320 px контраст остаётся ниже
  порога и составляет 2,83:1.

### Общий белый градиент полноширинных вступлений

- **Дата завершения.** 2026-11-19
- **Результат.** По указанию владельца белый градиент каталога стал общим для всех полноширинных
  вступлений и их сохранённых предпросмотров. Изменены `PageIntro.vue`, `page-intro.spec.ts` и
  UI-030. Build, typecheck, Prettier и 52 E2E прошли. Независимое UI-ревью проверило семь
  опубликованных страниц на ширинах 320–1280 px. Контраст подписи на четырёх сочетаниях страницы
  и ширины улучшился, но остался ниже 4,5:1.

### Белый градиент баннера каталога

- **Дата завершения.** 2026-11-19
- **Результат.** По замечанию владельца в каталоге и его сохранённом предпросмотре настроен
  белый градиент, который быстрее сходит на нет к центру баннера. На узком экране плотность под
  текстом выше, правый край прозрачный. Изменены `PageIntro.vue`, `CatalogPageBody.vue`,
  `page-intro.spec.ts` и UI-030. Build, typecheck, Prettier и 23 E2E прошли. Независимое
  UI-ревью проверило текущее фото на шести ширинах 320–1280 px. Минимальный контраст мелкого
  текста составил около 4,6:1. На полностью чёрном тестовом фото контраст подписи на широких
  экранах составил 3,24–3,34:1.

### Кнопочная подгрузка товаров

- **Дата завершения.** 2026-11-19
- **Результат.** По референсам владельца добавлена кнопочная подгрузка товаров в каталоге,
  брендах и preview. Счётчик/прогресс, append/dedupe, retry, scope reset, отмена stale-запросов
  и keyboard focus. UI-042 обновлён. Typecheck/build/format/diff-check, 46 E2E и дополнительный
  прогон 4/4 PASS. Независимый UI Design Guard — PASS, локальный Client обновлён и осмотрен.
- **Материалы.**

  - [Файлы и проверки](../docs/CATALOG_LOAD_MORE_2026-11-19.md).

### Переключатели булевых характеристик

- **Дата завершения.** 2026-11-19
- **Результат.** По замечанию владельца булевы значения характеристик каталога отображаются
  общими переключателями UiCheckbox variant="switch". Фактические options, OR/AND, legacy URL,
  desktop auto/mobile Apply сохранены. Изменены CatalogAttributeFilter.vue,
  catalog-attribute-values.spec.ts, catalog.spec.ts, CLIENT_UI_KIT.md и DONE.md.
  Typecheck/build/format/diff-check и 19 E2E PASS. Проверены пять ширин, клавиатура, axe и
  реальный localhost.

### Одно кольцо выбора цвета

- **Дата завершения.** 2026-11-19
- **Результат.** По замечанию владельца убрано двойное кольцо выбора цвета. UiColorSwatch
  выделяет выбор только внешним ink-кольцом 2 px. Внутренняя тонкая граница кружка сохраняется;
  при keyboard focus внешнее кольцо пунктирное. Правило UI-036 обновлено. Build/typecheck/format
  и 4 E2E выбора цвета PASS, пять ширин и UI Guard PASS.

### Цвета фильтров и индикатора наличия

- **Дата завершения.** 2026-11-19
- **Результат.** Дополнительные референсы цветов фильтров и статуса карточек. Checked
  checkbox/switch ink с белым индикатором, активная часть range ink, свободная line. ProductCard
  показывает наличие с зелёной/серой точкой по API. UI-035/UI-040 обновлены, UI-041 добавлен.
  Typecheck/build/format/diff-check, 37 Client E2E, пять ширин и независимый UI Guard PASS.
- **Материалы.**

  - [Изменённые файлы и проверки](../docs/CATALOG_COLORS_STOCK_2026-11-19.md).

### Элементы управления фильтрами и диапазоном цены

- **Дата завершения.** 2026-11-19
- **Результат.** Правки каталога по референсам владельца, UI-040. Светлые сортировка/checkbox,
  флаги-переключатели, цена с внутренними префиксами и связанными ползунками. API передаёт
  фактические границы цены. Client typecheck/build/format, 38 E2E, backend SQLite 39 tests и 1
  skip, Pint/PHPStan/architecture/OpenAPI PASS. PostgreSQL-прогон не выполнен из-за отсутствия
  доступного локального pdo_pgsql runtime.
  [Файлы и проверки](../docs/CATALOG_FILTER_CONTROLS_2026-11-19.md).

### Тёплая панель фильтров каталога

- **Дата завершения.** 2026-11-19
- **Результат.** Реализован выбранный владельцем первый тёплый референс каталога. Матовая панель
  фильтров, верхний сброс, светлые поля и заголовок выдачи; общая реализация для каталога,
  бренда и preview. UI-039 обновлён. Typecheck/build/format/diff-check и 39 Client E2E PASS;
  независимый UI Guard, пять ширин и реальный localhost.
  [Файлы и проверки](../docs/CATALOG_WARM_PANEL_2026-11-19.md).

### Фильтры по фактическим значениям характеристик

- **Дата завершения.** 2026-11-19
- **Результат.** По замечанию владельца ширина шва и все остальные характеристики выбираются
  только из фактических значений товаров; ручные поля характеристик убраны. DISTINCT всех типов
  до pagination, typed exact OR/AND, только реальные boolean-варианты, цвета кружками. Старые
  text/min/max URL и desktop-auto/mobile Apply сохранены; цена остаётся диапазоном.
  API/OpenAPI/UI-038 обновлены. Client typecheck/build/format, 42 E2E и независимый UI Guard
  PASS; backend SQLite103/PG100 tests, после финальной NUL-защиты choice31/31 tests,
  Pint/PHPStan/architecture PASS. Реальная затирка: «1-10» — 2 товара, «1-15» — 1 товар.
  Миграций/данных/Admin/коммита нет.
- **Материалы.**

  - [Файлы и проверки](../docs/CATALOG_ACTUAL_ATTRIBUTE_VALUES_2026-11-19.md).

### Автоматическое применение фильтров на desktop

- **Дата завершения.** 2026-11-18
- **Результат.** По запросу и явному выбору владельца desktop-фильтры каталога обновляют товары
  автоматически: checkbox/select сразу, ввод через 350 ms; mobile сохраняет draft/Apply.
  Сохранены URL/history, текущие карточки/controls при pending, scope metadata, scroll и отмена
  таймеров. Enter не обходит проверку диапазонов. Typecheck/build/format, 39 Client E2E,
  независимый UI Guard на пяти ширинах PASS. API/данных/миграций/коммита нет.
- **Материалы.**

  - [Файлы и проверки](../docs/CATALOG_REACTIVE_FILTERS_2026-11-18.md).

### Фактические размеры и образцы цветов

- **Дата завершения.** 2026-11-18
- **Результат.** По замечаниям владельца размеры каталога выбираются из реальных уникальных
  значений `razmer` всех публичных товаров scope до pagination, цвета выводятся кружками в ряд
  по сохранённым HEX-кодам с названием/selected/focus. Точный OR размеров, legacy text, общий
  UiColorSwatch, draft/Apply/chips/reset сохранены. API/OpenAPI/UI-036 обновлены.
  Typecheck/build/format, 36 Client E2E, 74 SQLite и 71 PostgreSQL tests, независимый UI Guard
  на пяти ширинах PASS. Миграций/Admin/data changes/коммита нет.
- **Материалы.**

  - [Файлы и проверки](../docs/CATALOG_SIZES_COLORS_2026-11-18.md).

### Отступ между фильтрами наличия и распродажи

- **Дата завершения.** 2026-11-18
- **Результат.** По уточнению владельца расстояние между checkbox «В наличии» и «Распродажа»
  уменьшено с 16 до 4 px общей группой в CatalogFilterForm. Внешние интервалы и touch-цели
  сохранены. Typecheck/build/format и 4 Client E2E (распродажа, mobile Apply/cancel, SSR, пять
  ширин/axe/hydration) PASS. Независимый UI Guard повторно проверил код и пять ширин: PASS.

### Фильтр «Распродажа»

- **Дата завершения.** 2026-11-18
- **Результат.** По замечанию владельца добавлен фильтр «Распродажа» под «В наличии» в общей
  форме Client-каталога, брендов и preview. Существующий `is_on_sale`, draft/Apply, URL, chip,
  сброс и история; публичный API валидирует boolean и фильтрует выдачу до pagination без сужения
  navigation/facets. OpenAPI/API/UI-kit обновлены. Typecheck/build/format, 32 Client E2E, SQLite
  backend и focused PostgreSQL PASS; независимый UI Guard code/PNG на пяти ширинах PASS.
  Миграций и коммита нет. [Файлы и проверки](../docs/CATALOG_SALE_FILTER_2026-11-18.md).

### Светло-серые флажки каталога

- **Дата завершения.** 2026-11-18
- **Результат.** Дополнительное уточнение владельца к компактным checkbox: светло-серый
  line-strong вместо тёмного muted, отмеченные также без чёрной заливки (bg-soft и
  muted-галочка). Build и 13 catalog E2E PASS; UI Guard code/visual PASS, цветовое уточнение
  внесено в UI-035. Ограничение контраста светлой рамки записано в отчёте.

### Компактные фильтры каталога

- **Дата завершения.** 2026-11-18
- **Результат.** По замечаниям владельца уплотнены фильтры каталога: поля/select от 36 px,
  checkbox-строки и applied chips от 28 px, серый контур checkbox, интервалы групп 16 px. Общие
  варианты primitives, на coarse pointer цели от 44 px; каталог/бренды/preview используют один
  вид. Typecheck/build/format/diff-check PASS; 68 Client E2E и ещё 16 catalog/select после
  финального уточнения цвета PASS. Независимый UI Design Guard PASS. API/миграций и коммита нет.
- **Материалы.**

  - [Файлы и проверки](../docs/CATALOG_DENSITY_2026-11-18.md).

### Выравнивание товарных карточек и компактный список выбора

- **Дата завершения.** 2026-11-18
- **Результат.** Замечания владельца к карточкам и спискам каталога: категория/цена выровнены в
  каждом ряду без обрезки названий, общий UiSelect компактный, без нативной стрелки/рамки при
  клике, со светлой плавной панелью. Сохранены keyboard, mobile draft/Apply и row сопутствующих.
  Typecheck/build/ format/diff-check, 80 Client E2E и независимый UI Design Guard PASS. Миграций
  и коммита нет. [Файлы и проверки](../docs/CATALOG_CONTROLS_2026-11-18.md).

### Выпадающие списки дочерних категорий

- **Дата завершения.** 2026-11-18
- **Результат.** Уточнение владельца к каталогу: родительские категории, включая «Сантехнику»,
  раскрывают dropdown всех потомков по parent_id API. В верхнем ряду только корни; внутри ссылка
  на все товары родителя, вложенные категории и сохранённые счётчики бренда. Новые активные дети
  появляются автоматически при загрузке. Мобильный draft сохранён. Typecheck/build/scoped
  format/diff-check, 44 Client E2E и независимый UI Design Guard PASS. Миграций и коммита нет.
- **Материалы.**

  - [Изменённые файлы и проверки](../docs/CATALOG_CATEGORY_DROPDOWNS_2026-11-18.md).

### Удаление нижнего градиента вступлений

- **Дата завершения.** 2026-11-17
- **Результат.** По замечанию владельца удалён нижний осветляющий градиент `::after` у общего
  вступительного блока PageIntro.vue. Изменение действует в каталоге и остальных потребителях
  общего компонента; правило UI-030 в CLIENT_UI_KIT.md обновлено. Typecheck, build, Prettier и 6
  page-intro E2E PASS (SSR, preview, fallback изображений, адаптивность 320–3840 px). Визуально
  проверен актуальный `/catalog`; независимый UI Design Guard PASS. Backend/API/миграции не
  менялись. Коммита нет.

### Мобильная верхняя строка шапки

- **Дата завершения.** 2026-11-12
- **Результат.** Верхняя строка Client: до 1024 px включительно оставлена только кнопка
  «заказать звонок» справа; текст, email, телефон и разделители скрыты. От 1025 px сохранена
  полная строка; контакты доступны в боковом меню. Изменены общие SiteHeader.vue и
  StorefrontHeader.vue, ожидания phone-mask и callback E2E, актуализировано правило UI-004 в
  CLIENT_UI_KIT.md. Typecheck/build, Prettier, 15 E2E и независимый UI Design Guard PASS;
  проверены 320/640/768/973/1024/1025/1280 px. Backend/API/миграции не менялись, коммита нет.

### Стабилизация фабрики брендов в backend CI

- **Дата завершения.** 2026-11-11
- **Результат.** Исправлено новое падение backend CI `b36eaa6`: `BrandFactory` больше не
  полагается на сбрасываемый между приложениями Faker unique; UUID-суффикс защищает name/slug
  тестовых брендов при сохранении строк PostgreSQL. Добавлена детерминированная регрессия со
  сбросом unique и повтором seed. PostgreSQL integration 32 tests/220 assertions, PostgreSQL
  feature 717/8908 и SQLite 815/9227 (7 skipped) PASS; Pint/PHPStan/architecture PASS. Отдельная
  Windows ошибка `ERR_NO_BUFFER_SPACE` не повторилась в hosted rerun на том же SHA: 230 browser
  и 319 unit tests PASS. Предыдущий appearance fix подтверждён hosted Linux Admin E2E 729/729.
  Изменения backend локальные, без commit/push.
  [Причины и проверки](../docs/CI_B36EAA6_REPAIR_2026-11-11.md).

### Стабилизация теста переключения подменю в Admin CI

- **Дата завершения.** 2026-11-11
- **Результат.** Исправлено падение Admin E2E в CI `ae62a5e`: тест переключения подменю больше
  не считает disabled-кнопку признаком завершённого PATCH. Оба сохранения проверяются с
  управляемой задержкой и ожиданием success status; проверки payload/reload/publish сохранены.
  Исходный failure воспроизведён детерминированно. Исправленный сценарий 20/20, весь appearance
  E2E 28/28, build, ESLint/Prettier изменённого файла и diff check PASS. Локально, без
  commit/push; новый hosted CI не запускался.
- **Материалы.**

  - [Причина и результаты](../docs/CI_AE62A5E_REPAIR_2026-11-11.md).

### Граница закреплённых категорий на всю ширину

- **Дата завершения.** 2026-11-11
- **Результат.** Нижняя граница закреплённых категорий растянута на всю ширину экрана по
  уточнению владельца. Border-image рисуется за пределами контейнера без изменения ширины меню,
  геометрии и scrollable overflow. Изменены CatalogListing.vue, UI-031 в docs/CLIENT_UI_KIT.md и
  этот статус. Client typecheck/build и форматирование компонента PASS; existing sticky E2E на
  пяти ширинах PASS. Свежий реальный screenshot подтверждает линию от края до края,
  горизонтального overflow нет. API/БД не менялись, без commit.

### Нижняя граница закреплённых категорий

- **Дата завершения.** 2026-11-11
- **Результат.** По уточнению владельца у закреплённого меню категорий добавлена нижняя граница
  1 px в существующем `--color-line`. В обычном положении она прозрачна; высота меню не
  меняется. Обновлены CatalogListing.vue, catalog-sticky-categories.spec.ts, UI-031 в
  docs/CLIENT_UI_KIT.md и этот статус. Client typecheck/build/format PASS; E2E прокрутки и
  границы на пяти ширинах PASS. Реальный каталог визуально проверен; API/БД не менялись. Без
  commit.

### Закрепление категорий под шапкой каталога

- **Дата завершения.** 2026-11-11
- **Результат.** Только на `/catalog` меню категорий закрепляется под основной шапкой при
  прокрутке до конца секции товаров и возвращается в исходное место при прокрутке вверх. Высота
  шапки измеряется существующим ResizeObserver; перенос категорий и палитра сохранены. Короткий
  экран поддерживает внутреннюю прокрутку меню; клавиатурный фокус товаров показывается ниже
  закреплённых слоёв. Изменены:
  `frontend/client/app/features/content/components/CatalogListing.vue`,
  `frontend/client/app/components/shared/SiteHeader.vue`, добавлены
  `frontend/client/app/composables/useSiteHeaderHeight.ts` и
  `frontend/client/e2e/catalog-sticky-categories.spec.ts`; обновлены `docs/CLIENT_UI_KIT.md`
  (UI-031) и этот статус. Client typecheck/build/format PASS; 7 E2E catalog-sticky-categories,
  catalog-card-standard и header-menu-placement PASS. Реальный каталог проверен на
  320/640/768/1024/1280 px, короткий экран 320×260 и клавиатурный фокус; независимый UI Design
  Guard PASS. API/БД/миграции не менялись. Без commit.

### Вступление страницы «О нас» со слайдером

- **Дата завершения.** 2026-11-10
- **Результат.** Исправлено пропавшее вступление на «О нас»: наличие слайдера ниже текста
  ошибочно скрывало PageIntro. Теперь его скрывает только первый включённый hero; нижний слайдер
  и пустой fallback используют H2, у страницы остаётся один H1. Согласованы public, saved
  preview и подсказка Admin. CMS-контент не менялся. Client typecheck/build/format, 35 E2E;
  Admin build/lint/format, 3 E2E/axe PASS. Свежие desktop/mobile скриншоты и независимый UI
  Design Guard PASS. Без commit.

### Независимые от порядка ключей проверки PostgreSQL CI

- **Дата завершения.** 2026-11-10
- **Результат.** Исправлено падение PostgreSQL CI коммита `db4f781`: три сравнения JSON-объекта
  в `PageIntroTest` больше не зависят от порядка ключей после `jsonb` round-trip; точный набор
  полей, значения и типы проверяются строго. Исходные 2 failures воспроизведены. PostgreSQL
  feature suite с CI seed `48048`: 716 tests / 8905 assertions PASS; полный SQLite: 814 tests /
  9224 assertions / 7 skipped; Pint и diff check PASS. Изменения локальные, без commit/push;
  новый hosted CI не запускался.
- **Материалы.**

  - [Причина, изменение и проверки](../docs/CI_DB4F781_REPAIR_2026-11-10.md).

### Панорамные фоны контентных страниц

- **Дата завершения.** 2026-11-10
- **Результат.** Сгенерированы и подключены девять настоящих панорамных фонов 3:1 2400×800 для
  каталога, о нас, контактов, сотрудничества, резки, росписи, доставки, оплаты и дизайнеров.
  Добавлены CMS-страницы delivery/payment/designers с опубликованными снимками и редактируемыми
  текстами; индексация отключена до уточнения содержания. Миграция 000002 идемпотентна и
  сохраняет чужой контент; применена локально. Client typecheck/format/Linux build и 20 E2E
  PASS, Backend 36 tests/495 assertions, Pint/PHPStan PASS. Независимый UI Design Guard принял
  реальные desktop/mobile страницы. Фото меняются через прежний редактор; навигация и
  API-контракт не менялись. Без commit.

### Полноширинный фон вступления

- **Дата завершения.** 2026-11-10
- **Результат.** По выбору владельца перенесён HTML «Фон на всю ширину» в PageIntro:
  cover-изображение под текстом на 320–3840 px, плавное осветление и нижний переход. На
  сверхшироких экранах усиленное осветление привязано к центральному контейнеру. Замена фото
  через Admin сохранена, подсказки обновлены для широкого кадра и автоматического crop. Client
  typecheck/format/Linux build PASS; 15 content/preview и итоговые 4 intro E2E PASS. Admin
  build, lint/format изменённого компонента и 2 intro E2E/axe PASS. Независимый UI Design Guard
  PASS. UI-030 и документация обновлены; API/БД не менялись, commit не создавался.

### Вступительные блоки контентных страниц

- **Дата завершения.** 2026-11-10
- **Результат.** Вступительные блоки контентных страниц по утверждённому первому референсу
  (UI-030). Общий PageIntro, шесть тематических WebP и загрузка/медиатека/ alt/возврат к
  стандартному фото в настройках страницы. Page.intro проходит сохранение черновика, preview,
  публикацию и защиту медиа. Миграция применена локально; OpenAPI v20. Client
  typecheck/format/Linux build, 19 E2E и итоговые 4 feature E2E PASS; Backend 71 regression
  tests (704 assertions), Pint/PHPStan/ architecture/OpenAPI PASS. Admin lint/format/build, 319
  unit, целевые 2 E2E PASS; полный E2E: 724 PASS, 4 отличия прежних screenshot-эталонов на
  /products, /roles, /permissions, /settings (211–313 px), без обновления baseline. Независимый
  UI Design Guard PASS. Без commit. Отчёт: docs/PAGE_INTRO_IMPLEMENTATION.md.

### Повторная проверка октябрьских задач CI и зависимостей

- **Дата завершения.** 2026-11-10
- **Результат.** Перепроверены два октябрьских пункта IN_PROGRESS: исторический Windows
  follow-up PR #5 уже PASS, старые Client 11 high больше не воспроизводятся. Client обновлён до
  Nuxt 4.6.4/Nitro 2.13.6; install/typecheck/build/format, 135 production E2E, 2 dev E2E и 7
  Node tests PASS. Исправлен устаревший contact smoke: real Laravel/PostgreSQL/Redis GREEN 1/1.
  UI Guard принял 6 Windows и 2 Linux hosted эталона; целевые строгие Linux tests PASS 2/2.
  Независимый code review без P1/P2. Изменения опубликованы в `d5ef27c`; и
  [Windows CI](https://github.com/Dennis-Job/AgatCeramic/actions/runs/42767832283) завершились
  SUCCESS на этом commit. CI follow-up закрыт; ожидание upstream moderate/low fixes перенесено в
  TODO. Активных задач в IN_PROGRESS нет.
- **Материалы.**

  - [основной CI](https://github.com/Dennis-Job/AgatCeramic/actions/runs/42767832304)
  - [Изменённые файлы, проверки и ограничения](../docs/CI_FOLLOWUP_2026-11-09.md).

### Одноколоночный порядок блоков страниц

- **Дата завершения.** 2026-11-09
- **Результат.** Список «Порядок блоков» в Admin-редакторе страниц переведён в один столбец на
  всех ширинах. Lint, format:check, 314 unit-тестов, production build и профильный
  content-blocks E2E PASS (axe и отсутствие overflow на 320/640/768/1024/1280 px). UI Design
  Guard PASS; реальная главная проверена на 1097 px. API и миграции не менялись.

### Ширина текста юридических документов витрины

- **Дата завершения.** 2026-11-09
- **Результат.** Убрано дополнительное ограничение 880 px у текста юридических документов
  Client. `LegalDocumentPage` занимает всю внутреннюю ширину основного контейнера на
  `/privacy-policy/` и `/personal-data/`; правило закреплено в CLIENT_UI_KIT (UI-029).
  Typecheck, production build, форматирование компонента и 4 профильных E2E PASS; геометрия
  обеих реальных страниц на 320/640/768/1024/1280 px — полная ширина без overflow. Независимый
  UI Design Guard PASS. Backend, данные и API-контракт не менялись.

### Размер окна предпросмотра юридических документов

- **Дата завершения.** 2026-11-09
- **Результат.** Расширено окно предпросмотра юридических документов до 1024 px; кнопки
  размещаются в один ряд на desktop, включая viewport 1102 px из замечания. На мобильных
  сохранён перенос без overflow. Settings E2E 5 PASS, 314 unit tests, lint/format/build и
  независимый UI Design Guard PASS.

### Редактирование черновиков юридических документов

- **Дата завершения.** 2026-11-09
- **Результат.** Добавлено редактирование черновиков юридических документов: действие в строке и
  preview, сохранение в тот же ID, отмена, сохранение ввода при ошибке. Опубликованные версии
  защищены сервером; update/publish разделяют row lock. Admin 314 unit + 17 E2E PASS; backend
  808 tests / 7 SKIP, отдельная PostgreSQL 11/197 PASS. UI Design Guard/code review PASS.
- **Материалы.**

  - [Поведение, файлы и проверки](../docs/LEGAL_DRAFT_EDIT_2026-11-09.md).

### Визуальный редактор юридических документов

- **Дата завершения.** 2026-11-09
- **Результат.** В настройках выровнены статусы юридических документов и добавлен минимальный
  визуальный редактор: H2/H3, жирный/курсив, списки, безопасные ссылки, left/right/justify.
  Форматирование хранится отдельно от совместимого plain body и выводится клиентским SSR.
  Локальная добавочная миграция применена, старые версии сохранены; UI Design Guard и code
  review PASS. Проверки редактора PASS; ограничения полного регрессионного прогона и список
  изменённых областей —
- **Материалы.**

  - [в отчёте](../docs/LEGAL_DOCUMENT_EDITOR_2026-11-09.md).

### Покупка товаров без признака распродажи

- **Дата завершения.** 2026-11-09
- **Результат.** Исправлена покупка обычных товаров: `is_on_sale` означает только «Распродажа» и
  больше не блокирует каталог, карточку, корзину, варианты/связи или Schema.org. 41 E2E PASS,
  backend 30 PASS / 2 PostgreSQL-only SKIP; typecheck/build/format/PHPStan/OpenAPI и независимый
  UI Guard PASS. Отмеченный владельцем смеситель добавлен в реальную корзину из каталога.
- **Материалы.**

  - [Причина, изменённые файлы и проверки](../docs/REGULAR_PRODUCT_PURCHASE_FIX_2026-11-09.md).

### Лимит запросов Admin при обработке заказов и обращениях

- **Дата завершения.** 2026-11-09
- **Результат.** Исправлены частые 429 при смене статусов заказов и обращений: авторизованный
  Admin получает 300 запросов/мин на сотрудника отдельно от public 60/IP; специальные лимиты
  входа и форм сохранены. Восстановлены Retry-After/X-RateLimit-* в ошибках. Regression
  RED→GREEN: 4 PASS; полный backend suite с memory_limit=1G: 789 PASS / 7 PostgreSQL-only SKIP.
  Pint/PHPStan/architecture/Composer audit/OpenAPI и независимое code review PASS.
- **Материалы.**

  - [Причина, файлы и проверки](../docs/ADMIN_API_RATE_LIMIT_2026-11-09.md).

### Короткие номера новых заказов

- **Дата завершения.** 2026-11-09
- **Результат.** Введены короткие номера новых заказов `ID клиента-порядковый номер`. Клиент
  определяется по нормализованному телефону без регистрации. Счётчик атомарный, replay/ошибка не
  расходуют номер; retention удаляет связь и телефон после последнего заказа. Локальная миграция
  применена, все 3 прежних номера сохранены. Backend 785 PASS / 7 SKIP; PostgreSQL 6
  concurrency + 16 feature PASS; Pint/PHPStan/architecture/OpenAPI PASS. Независимое ревью
  выполнено, замечание по nullable контактам обезличенного AdminOrder исправлено с RED→GREEN
  тестом.
- **Материалы.**

  - [Изменённые файлы и проверки](../docs/READABLE_ORDER_NUMBERS_2026-11-09.md).

### Бейджи оплаты в одну строку

- **Дата завершения.** 2026-11-09
- **Результат.** Убран перенос текста внутри бейджей оплаты в OrdersList (desktop/mobile) и
  OrderDetails через whitespace-nowrap. Build/ESLint/Prettier и 16 E2E PASS; визуально проверен
  «Ожидает оплаты» на реальном списке.
- **Материалы.**

  - [Файлы и проверки](../docs/ADMIN_ORDERS_REDESIGN_2026-11-05.md).

### Цветные бейджи оплаты

- **Дата завершения.** 2026-11-09
- **Результат.** Добавлены цветные бейджи оплаты в таблицу, мобильные карточки и сводку заказа:
  возврат красный, оплачено зелёный, частичная оплата голубая, ожидание/отсутствие оплаты
  жёлтые. Общий paymentStatusTone и существующий UiBadge. Build/lint/format, 309 unit, 16 E2E и
  независимый UI Design Guard PASS. API/БД без изменений.
- **Материалы.**

  - [Файлы и проверки](../docs/ADMIN_ORDERS_REDESIGN_2026-11-05.md).

### Цвета этапов заказа и счётчика «В работе»

- **Дата завершения.** 2026-11-09
- **Результат.** Уточнены цвета заказов по указанию владельца: «В обработке», «Ожидает
  уточнения», «Комплектация» и счётчик «В работе» жёлтые; «Подтверждён», доставка и её счётчик
  голубые. Общий orderStatusTone, без изменения tokens/API/БД. Build/lint/format, 309 unit, 16
  E2E и UI Guard PASS.
- **Материалы.**

  - [Файл и проверки](../docs/ADMIN_ORDERS_REDESIGN_2026-11-05.md).

### Разделение статусов заказа и оплаты

- **Дата завершения.** 2026-11-09
- **Результат.** Удалено дублирование оплаты в выборе статуса заказа: «Ожидает оплаты» и
  «Оплачен» доступны только как legacy-подписи старых заказов, сервер отклоняет новые переходы в
  них. Отдельная оплата, история и рабочие очереди сохранены. API v18.0, без миграций.
  Build/lint/format, 309 unit, 769 backend (+7 штатных skips), 16 профильных E2E и независимый
  UI Guard PASS. PostgreSQL-проверка ограничена отсутствующим драйвером PHP.
- **Материалы.**

  - [Файлы и проверки](../docs/ORDER_STATUS_PAYMENT_SEPARATION_2026-11-09.md).

### Счётчики активных очередей заказов

- **Дата завершения.** 2026-11-05
- **Результат.** Счётчики активных очередей заказов по образцу обращений: «Новые», «В работе»,
  «В доставке», включая нули и мобильный select. Независимы от фильтров и месяца, обновляются
  после сохранения статуса; ошибка имеет отдельный retry. API v17.1, без миграций.
  Build/lint/format, 309 unit, Windows 59 и Linux 28 E2E PASS; независимый UI Design Guard
  принял результат и восемь эталонов.
  [Файлы и проверки](../docs/ADMIN_ORDER_COUNTS_2026-11-05.md).

### Назначение ответственного менеджера заказа

- **Дата завершения.** 2026-11-05
- **Результат.** Ответственный менеджер заказа: ручное назначение, переназначение и снятие по
  образцу обращений; active + orders.manage, отдельная колонка/мобильная подпись и серверные
  фильтры. Черновики статуса/оплаты/комментария сохраняются, есть audit, permissions,
  error/retry и защита поздних ответов. Nullable migration проверена PostgreSQL up/down/up и
  применена локально. API v17.0 документирует обновление строгого AdminOrder; публичный checkout
  не раскрывает сотрудника. Build/lint/format, 306 unit, 761 backend (+7 штатных skips),
  PostgreSQL 30/239, по 26 финальных Windows/Linux E2E PASS; независимый UI/code/security Guard
  принял результат и восемь snapshots.
  [Файлы и проверки](../docs/ORDER_ASSIGNMENT_2026-11-05.md).

### Кнопка сохранения оплаты заказа

- **Дата завершения.** 2026-11-05
- **Результат.** В карточке заказа кнопка оплаты выровнена справа от select, как у статуса;
  единая подпись «Сохранить», отдельное доступное имя оплаты. Мобильное складывание и
  дополнительные поля сохранены. Build/lint/format, 301 unit, 11 профильных E2E и независимый UI
  Design Guard PASS. По вопросу владельца подтверждено отсутствие постоянного ответственного у
  заказа; фиксируются исполнители действий, назначение не добавлялось.
- **Материалы.**

  - [Результат и файлы](../docs/ADMIN_ORDERS_REDESIGN_2026-11-05.md).

### Шесть рабочих вкладок заказов

- **Дата завершения.** 2026-11-05
- **Результат.** Уточнение заказов: десять этапов заменены шестью рабочими вкладками.
  Промежуточные этапы сгруппированы во «В работе», оплата остаётся отдельным фильтром; полный
  справочник доступен в карточке. Добавлен совместимый серверный statuses[] до пагинации (API
  v16.2). Build/lint/format, 301 unit, 23 профильных E2E, PostgreSQL 5/44 и API/OpenAPI 9/2763
  PASS. Независимый UI Design Guard принял код и скриншоты; проверена одна строка вкладок на
  1024/1102/1280. [Файлы и проверки](../docs/ADMIN_ORDERS_REDESIGN_2026-11-05.md).

### Месячная статистика и рабочая область заказов

- **Дата завершения.** 2026-11-05
- **Результат.** Заказы приведены к странице обращений: месячная статистика
  всего/новые/завершённые/отменённые, вкладки статусов с компактным select, фильтры и таблица в
  контейнере, правая панель с оплатой/историей/комментариями. Защищены несохранённые формы и
  deep-link focus, сохранение одной формы сохраняет черновик соседней. Обе отмеченные поясняющие
  строки обращений удалены. Общие AdminSidePanel/AdminMonthlyStatistics, API v16.1, без
  миграций. Build/lint/format, 300 unit, 750 backend (+7 штатных skips), профильные Windows
  57/57 и Linux 33/33 PASS. Независимый UI Design Guard принял реализацию и 16 Windows/Linux
  snapshots. Полный Windows: 701/719 до принятия снимков; восемь различий посторонних страниц
  сохранены, два transient failures повторно прошли.
  [Отчёт, файлы и ограничения](../docs/ADMIN_ORDERS_REDESIGN_2026-11-05.md).

### Подписи формы оформления и ссылка на политику

- **Дата завершения.** 2026-11-05
- **Результат.** Фраза «политикой конфиденциальности» в checkout целиком стала одной ссылкой.
  Поле имени подписано «Фамилия, имя, отчество», сообщение ошибки также без сокращения. Общие
  UiTextField/UiTextarea используют подписи по orderExample.html: 10 px, 500, 0.2em, uppercase,
  muted, отступ 8 px. Правило действует в оформлении, обратном звонке и форме сотрудничества;
  проверка — field-labels.spec.ts и профильные регрессии форм: 35 браузерных тестов PASS,
  typecheck/build/format PASS, пять ширин и независимый UI Design Guard приняты. API и миграции
  не менялись.

### Обязательный email при оформлении заказа

- **Дата завершения.** 2026-11-05
- **Результат.** Email обязателен при новом checkout: поле Client и server-side валидация
  отклоняют отсутствие, null, пустоту и неверный формат до сохранения заказа;
  старые/обезличенные данные остаются nullable. OpenAPI v16.0 и migration plan отражают
  согласованное владельцем изменение. Все 6 advisory Symfony исправлены минимальным обновлением
  http-foundation/http-kernel/routing до 7.4.23; Composer audit больше не находит уязвимостей.
  Подробности —
- **Материалы.**

  - [SYMFONY_SECURITY_2026-11-05.md](../docs/SYMFONY_SECURITY_2026-11-05.md).

### Письма о новых заказах

- **Дата завершения.** 2026-11-05
- **Результат.** Уведомления о новых заказах: магазин получает письмо на notification_email,
  клиент — подтверждение в стиле AgatCeramic со всеми введёнными данными, составом/итогом и
  публичными контактами. Независимые order_mail_deliveries, ID-only jobs, after-commit dispatch
  и bounded recovery сохраняют отправки при сбоях без повторения успешного письма. Старые jobs
  совместимы; исторической рассылки нет. Миграция применена локально, queue/scheduler обновлены.
  Проверки и ограничение dependency audit — в
  [ORDER_EMAILS_2026-11-05.md](../docs/ORDER_EMAILS_2026-11-05.md).

### Оформление полей и сводки заказа

- **Дата завершения.** 2026-11-03
- **Результат.** У полей контактов и доставки на `/checkout` белый фон по `orderExample.html`.
  Сводка заказа показывает «Нет фото», если изображения нет или оно не загрузилось. Проверка
  добавлена в `checkout.spec.ts`.

### Компактный счётчик количества в корзине

- **Дата завершения.** 2026-11-03
- **Результат.** На странице корзины счётчик количества использует компактный вариант правой
  панели. Колонка счётчика сужена до 100 px, чтобы освободить место для названия товара.
  Сравнение размеров добавлено в `checkout.spec.ts`.

### Восстановление счётчика корзины после перезагрузки

- **Дата завершения.** 2026-11-03
- **Результат.** Счётчик корзины в шапке восстанавливается после перезагрузки страницы по
  сохранённому токену. Если токена нет или он истёк, фоновая загрузка не создаёт новую корзину.
  Сценарии проверяются в cart.spec.ts.

### Сообщения о доступном остатке товара

- **Дата завершения.** 2026-11-03
- **Результат.** При нехватке остатка корзина показывает название товара и доступное количество
  с единицей продажи. Для нулевого остатка выводится сообщение об отсутствии товара. При отказе
  валидации кнопка «Повторить» скрыта. Сохранённое количество не меняется. Обновлены API и тесты
  корзины.

### Оформление боковой корзины

- **Дата завершения.** 2026-11-03
- **Результат.** Внешний вид корзины приведён к `exampleSite.html`. Правый drawer занимает до
  460 px, список товаров прокручивается отдельно, сумма и кнопка «Продолжить выбор» закреплены
  внизу. Использованы общие UiDialog, UiCloseButton и компактный вариант UiQuantityInput.
  Проверены реальный товар, пять ширин, ошибки, возврат фокуса и axe. Независимый UI Design
  Guard принял результат. Правило закреплено в CLIENT_UI_KIT.md.

### Восстановление гостевой корзины при HTTP 419

- **Дата завершения.** 2026-11-03
- **Результат.** Исправлена ошибка HTTP 419 при добавлении товаров в гостевую корзину из Client.
  Маршруты корзины используют `X-Cart-Token` без сессии. Регрессионный тест проверяет
  добавление, изменение количества и удаление с источника, указанного в настройках Sanctum.

### Две колонки во вкладке характеристик

- **Дата завершения.** 2026-11-03
- **Результат.** Вкладка «Характеристики» использует две независимые колонки. Группы заполняют
  колонки сверху вниз и остаются целыми. Между группами 26 px, на ширине до 520 px порядок
  сохраняется в одной колонке. Изменены ProductInfoTabs.vue, product-pages.spec.ts и
  CLIENT_UI_KIT.md. Реальная карточка «Аллеи» сверена с согласованным макетом. Независимый UI
  Design Guard принял компоновку на ширинах от 320 до 1280 px. Прошли 25 браузерных и 7
  модульных тестов, сборка, типизация и форматирование.

### Единицы измерения в подписях вариантов

- **Дата завершения.** 2026-11-03
- **Результат.** Подписи вариантов показывают единицы измерения из характеристик товара. На
  «Аллее» размер отображается в миллиметрах. Изменены variantLabels.ts,
  product-variant-choices.test.mjs, product-group-roles.spec.ts и CLIENT_UI_KIT.md. Проверены
  пять ширин от 320 до 1280 px и выбор с клавиатуры. Прошли 25 браузерных и 7 модульных тестов,
  сборка, типизация и форматирование. Независимый UI Design Guard принял изменение.

### Разделители карточки товара

- **Дата завершения.** 2026-11-03
- **Результат.** Устранены лишние линии в карточке товара. Без вариантов остаётся один
  разделитель между ценой и формой покупки. Если за вкладками сразу идёт подвал, верхняя линия
  подвала служит единственной границей. Изменены ProductPurchase.vue, ProductInfoTabs.vue,
  ProductDetail.vue, product-pages.spec.ts и CLIENT_UI_KIT.md. Проверены «Старый керамик два» и
  карточка с вариантами. Прошли 25 браузерных и 6 модульных тестов, сборка, типизация и
  форматирование. UI Design Guard принял обе границы на пяти ширинах от 320 до 1280 px.

### Миниатюры цветов и текстовые варианты товара

- **Дата завершения.** 2026-11-03
- **Результат.** Цвет в карточке товара показан с миниатюрами. Размер и остальные варианты
  оформлены текстовыми кнопками по productExample.html. У текущего варианта чёрный фон и белый
  текст, у доступных альтернатив светлый фон и рамка. Изменены ProductPurchase.vue,
  product-group-roles.spec.ts и CLIENT_UI_KIT.md. Проверены клавиатура и реальная карточка
  «Аллеи» на пяти ширинах от 320 до 1280 px. Прошли 24 браузерных и 6 модульных тестов, сборка,
  типизация и форматирование. Независимый UI Design Guard принял оформление.

### Независимый выбор вариантов по характеристикам

- **Дата завершения.** 2026-11-03
- **Результат.** Выбор вариантов в карточке товара разделён по характеристикам. Каждая ссылка
  меняет одну характеристику и сохраняет значения остальных. После перехода на другую карточку
  список пересчитывается. Для товаров с одинаковыми значениями осей сохранён отдельный выбор
  артикула. Изменены ProductPurchase.vue, variantLabels.ts, product-group-roles.spec.ts и
  фикстура product-api.mjs. Добавлен product-variant-choices.test.mjs. Проверены реальная
  карточка «Аллеи», навигация клавиатурой и пять ширин от 320 до 1280 px. Независимый UI Design
  Guard принял изменения. Прошли 6 модульных и 116 браузерных тестов, сборка, типизация и
  форматирование. Описание выбора обновлено в [Client UI-kit](../docs/CLIENT_UI_KIT.md).

### Добавление связанных товаров по полному SKU

- **Дата завершения.** 2026-11-02
- **Результат.** Переработано добавление связанных товаров: одно поле полного SKU, статический
  результат с названием/SKU и действиями «В сопутствующие» / «В рекомендуемые». После добавления
  поле очищается и получает фокус. Добавленные строки показывают название/SKU без выбора другого
  товара; тип, порядок и удаление доступны, весь список сохраняется через «Сохранить связи».
  Точный SKU приоритетен перед limit; текущий товар и дубли исключены. PASS: 293 Admin unit, 69
  production E2E (пять ширин/axe), backend 715 tests (4 existing PostgreSQL-specific skips),
  Pint/PHPStan, lint/format/build. UI Design Guard accepted. API URL/schema и БД сохранены,
  commit не создавался. Файлы и проверки:
  [отчёт](../docs/PRODUCT_RELATION_SEARCH_2026-11-02.md).

### Списки выбора в строках рекомендаций

- **Дата завершения.** 2026-11-02
- **Результат.** Устранено обрезание меню строк рекомендаций родительским блоком.
  ProductRelationsSection использует UiSelect teleport-menu для выбора товара и типа связи;
  общий primitive не менялся. ProductRelations E2E расширен пятью регрессиями с
  hit-testing/viewport/Escape/focus/axe. PASS: 11 E2E, 291 unit, lint/format/build; независимый
  UI Design Guard accepted. Проверено на реальном третьем списке в Admin. Подробности и файлы:
  [отчёт](../docs/PRODUCT_RELATION_SEARCH_2026-11-02.md). API/данные не менялись.

### Поиск сопутствующих товаров на шаге «Проверка»

- **Дата завершения.** 2026-11-02
- **Результат.** Исправлен поиск сопутствующих товаров на шаге «Проверка»: debounce по
  названию/SKU, Enter и «Найти», видимый выбор результата перед «Добавить», несколько добавлений
  до одного сохранения. Подписи выбранных товаров сохраняются при новом поиске; stale responses,
  дубли и гонка начальной загрузки закрыты. Локальные loading/error/empty/retry состояния
  используют общий UI-kit. PASS: Admin lint/format/build, 291 unit, 68 production E2E (пять
  ширин/axe), backend 5 tests / 27 assertions. UI Design Guard accepted; реальный SKU 6000034
  найден в локальном Admin. API/БД и данные не менялись, commit не создавался. Изменённые файлы
  и подробности: [отчёт](../docs/PRODUCT_RELATION_SEARCH_2026-11-02.md).

### Подвал шага «Варианты модели»

- **Дата завершения.** 2026-11-02
- **Результат.** Футер шага «Варианты модели»: пояснение скрыто за значком «!»; «Удалить
  группу», «Не объединять» и «Сохранить группу» помещаются в один ряд от 640 px, на 320 px
  сохраняется безопасный перенос. Общий UiHelpTooltip переиспользует прежнее поведение UiField:
  hover/focus/tap, Escape и доступное имя. Изменены ProductEditor.vue, UiField.vue, добавлен
  UiHelpTooltip.vue; обновлены UiKitShowcase.vue, его inventory test, catalog.spec.ts и
  shared/UI_KIT.md. Lint/format/build и 285 unit tests PASS; реальный товар проверен на пяти
  ширинах, открытие подсказки и Escape — PASS. Независимый UI Design Guard accepted. Целевые
  E2E: 6 PASS. Полный Docker E2E: 707 PASS / 2 FAIL — старое ожидание постоянно видимого
  пояснения и таймаут скриншота page-seo. Ожидание обновлено; оба сценария повторены
  последовательно через --last-failed: 2 PASS. Windows E2E не стартовал из-за отсутствия
  Chromium в sandbox; проверка выполнена в штатном Docker-окружении. Сборка предупреждает о
  размере JS chunk >500 kB. API, миграции и данные не менялись; commit не создавался.

### Роли характеристик товарной группы

- **Дата завершения.** 2026-11-02
- **Результат.** Три роли характеристик товарной группы: выбор варианта, индивидуальные и общие.
  Форма создания/копирования/редактирования сохраняет роли; индивидуальные параметры упаковки не
  синхронизируются соседям, общие значения и очистка синхронизируются. Несохранённые роли
  блокируют опасное сохранение значений. Excel групп содержит 20 индивидуальных колонок; старые
  файлы сохраняют настройки, новые пустые колонки очищают явно. Обычный товарный/категорийный
  Excel учитывает роли. Одинаковые оси допустимы; Client различает повторные подписи названием,
  затем SKU. API v15.0 и добавочная миграция применены локально, очередь graceful restarted.
- **Проверки.** Проверки: backend 717 tests / 7876 assertions (4 SQLite skips), PostgreSQL 55 /
  501, API/contract 43 PASS; Admin unit 285 / E2E 85, Client Node 2 / E2E 14 PASS.
  Pint/PHPStan/architecture/Composer validate+audit, Admin lint/format/build, Client
  typecheck/format/build PASS. Независимый code review и UI Design Guard accepted; исправлен
  случай одинаковых названий и осей. Список файлов и порядок работы:
  [отчёт](../docs/PRODUCT_GROUP_ROLES_2026-11-02.md). Commit не создавался.

### Названия групп характеристик в карточке товара

- **Дата завершения.** 2026-11-02
- **Результат.** Названия групп характеристик показаны во вкладке товара (UI-024).
  ProductInfoTabs группирует по id, сортирует по sort_order, сохраняет порядок значений внутри
  группы; компактный eyebrow-заголовок и тонкие разделители продолжают стиль сайта. Две колонки,
  до 520 px одна, перенос длинных строк. Значения без группы видны в «Прочие характеристики»,
  старые ответы сохраняют плоский список, пустые группы не выводятся. API v14.0 передаёт
  nullable group с id/name/sort_order; eager loading без запросов при сериализации. Маршруты
  /api/v1 прежние; версия повышена из-за закрытой прежней response-schema.
- **Проверки.** PASS: Client typecheck/build/scoped Prettier; product-pages и
  product-collections 21 E2E (пять ширин, SSR/hydration, axe, длинные/пустые/старые данные).
  Backend composer test: 700 passed, 4 skipped, 7777 assertions; scoped SQLite/PostgreSQL по 16
  tests/154 assertions. Pint/PHPStan/architecture, Composer validate/audit, OpenAPI
  lint/compatibility и git diff --check — PASS. Независимый UI Design Guard принял скриншоты
  пяти ширин и живую карточку «Керамогранит Аллея Серый 30x30» на 1280/320 px: верные группы,
  нет overflow и page errors. Локальный Client обновлён. Миграции и товарные данные не менялись.
- **Изменённые файлы.** backend/app/Http/Resources/PublicProductAttributeResource.php,
  backend/app/Queries/PublicProductQuery.php, backend/tests/Feature/Api/PublicProductTest.php;
  frontend/client/app/features/product/components/ProductInfoTabs.vue,
  frontend/client/app/features/product/types/product.ts,
  frontend/client/e2e/fixtures/product-api.mjs, frontend/client/e2e/product-pages.spec.ts;
  docs/API.md, docs/openapi.json, docs/OPENAPI_MIGRATION_PLAN.md, docs/CLIENT_UI_KIT.md и
  tasks/DONE.md.

### Плашка «Распродажа» в карточках

- **Дата завершения.** 2026-11-02
- **Результат.** Добавлена русская плашка «Распродажа» по SALE референса. Один ProductSaleBadge
  используется в ProductCard (каталог/рекомендации/preview) и ProductGallery через флаг из
  ProductDetail. Видимость строго по is_on_sale, независимо от old_price/остатка/фото;
  компактные row сопутствующих сохранены. Стиль ink/white, 9 px/.2em, 7×12 px, inset16/18; клики
  и zoom не перекрывает. Обновлены четыре компонента, fixtures,
  product-pages/catalog-card-standard E2E и Client UI-kit (UI-023). PASS:
  typecheck/build/Prettier, 45 E2E, пять ширин, touch, SSR/hydration, flag true/false и gallery
  zoom; независимый UI Design Guard принят. Локальный Client обновлён: live каталог показывает 7
  плашек для 7 отмеченных товаров. API, миграции и данные не менялись.

### Единый вид товарных карточек и рекомендаций

- **Дата завершения.** 2026-11-02
- **Результат.** Карточка рекомендаций закреплена как единый эталон товарных плиток Client
  (UI-022). CatalogListing, каталоговые контентные блоки/preview и рекомендации используют
  ProductCardList/ProductCard: единая сетка 3/2/1, фото, производитель, категория/размер, цена и
  «В корзину +», keyboard/touch, cart busy/error/toast. По прямому ответу владельца row
  сопутствующих сохранён. PublicCatalogProductResource переиспользует PublicProductCardResource;
  каталог получил in_stock/size с пакетной загрузкой, без запросов из Resource. Обновлены типы,
  API/OpenAPI, Client AGENTS/UI-kit и профильные тесты. PASS: typecheck/build/Prettier, 44 E2E,
  15 SQLite/OpenAPI и 14 PostgreSQL tests в изолированной временной БД,
  Pint/PHPStan/architecture/Composer validate/audit. UI Design Guard принял пять ширин, preview,
  рекомендации и touch с известным замечанием контраста заглушки фото 4.25:1 (утверждённые цвета
  сохранены). Локальный Client обновлён: все 11 товаров живого каталога используют эталон,
  старой дублированной разметки нет. Миграции и товарные данные не менялись.

### Разделитель между рекомендациями и подвалом

- **Дата завершения.** 2026-11-02
- **Результат.** Разделитель между рекомендациями и футером Client уменьшен с суммарных 2 px до
  1 px: удалена нижняя граница ProductCollections, сохранена верхняя граница общего SiteFooter.
  Палитра и отступы не менялись. Обновлены Client UI-kit и existing responsive E2E (сумма границ
  == 1 на 320/640/768/1024/1280 px). Typecheck/build/Prettier и 9 product E2E — PASS; локальный
  Client обновлён.

### Подпись кнопки покупки в рекомендациях

- **Дата завершения.** 2026-11-02
- **Результат.** Текст overlay-кнопки рекомендаций заменён на «В корзину +» точно по SIMILAR в
  `productExample.html`. Busy «Добавляем…» и row «Добавить» сохранены. Изменены ProductCard,
  ожидаемые labels в product-pages E2E и Client UI-kit. Typecheck/build/Prettier и 9 product E2E
  с пятью ширинами, keyboard/touch, корзиной и axe — PASS. Локальный Client обновлён.

### Подписи рекомендованных товаров

- **Дата завершения.** 2026-11-02
- **Результат.** Уточнены подписи рекомендованных товаров: производитель над названием
  заглавными буквами; под названием категория и размер из видимой характеристики `razmer`, с
  единицей измерения. Без размера — только категория, без производителя — без пустой строки. Row
  сопутствующих не менялся. Добавлен nullable `size` в публичный API detail/group/relations с
  eager-loading и без запросов из Resource; OpenAPI/API и Client UI-kit обновлены. PASS: 13
  backend SQLite/OpenAPI tests, 12 PostgreSQL tests в изолированном временном контейнере,
  PHPStan, Pint, architecture, Composer validate/audit; Client typecheck/build/Prettier, 9
  финальных product E2E и 17 регрессий корзины/коллекций/UI-kit, пять ширин, keyboard/touch и
  axe. Независимый UI Design Guard принял screenshots. Dev-контейнер Client перезапущен,
  проверен реальный SSR: «Ступени · 300х300 мм» для рекомендованной ступени Аллея. Миграции и
  сохранённые товарные данные не менялись.

### Рекомендации и варианты в карточке товара

- **Дата завершения.** 2026-11-02
- **Результат.** Нижняя секция «Варианты товара» удалена из Client, выбор в блоке покупки
  сохранён. «Рекомендуем посмотреть» оформлен по SIMILAR из `productExample.html`: «Обратите
  внимание», центрированный заголовок без описания, светлый band, grid 3/2/1 и кнопка поверх
  фото с hover/focus; на touch кнопка постоянно видна. Обновлены ProductCollections,
  ProductCard, UiButton image-overlay, цветовые токены и Client UI-kit (UI-021). Typecheck,
  production build, scoped Prettier, 35 E2E (товар/коллекции/корзина/ UI-kit/контент), пять
  ширин, keyboard/touch и axe — PASS. Независимый UI Design Guard принял screenshots, замечание
  фокуса фото исправлено. API и миграции не менялись.

### Блок сопутствующих товаров витрины

- **Дата завершения.** 2026-11-02
- **Результат.** Блок сопутствующих товаров Client оформлен по ACCESSORIES из
  `productExample.html`: «Сопутствующие товары» / «Что ещё понадобится» / «К этому товару»,
  список 900 px, компактные строки и контурные кнопки. Переиспользованы SectionHeading,
  ProductCard row и UiButton outline/compact; данные и добавление в корзину сохранены.
  Typecheck, production build, scoped Prettier и 25 E2E (товар/коллекции/корзина/UI-kit), пять
  ширин и axe — PASS. Независимый UI Design Guard принял пять screenshots; API и миграции не
  менялись. Правило закреплено в [Client UI-kit](../docs/CLIENT_UI_KIT.md).

## Октябрь 2026

### Проверка и применение миграций локальной БД

- **Дата завершения.** 2026-10-31
- **Результат.** Проверка локальной БД: применены две недостающие миграции баннеров от 27
  октября, затем загружен актуальный `origin/main` (`5a0d7d2`) и применена миграция коллекций от
  30 октября: итог 71/71 без pending. До изменений создана зашифрованная копия вне репозитория с
  ключом в macOS Keychain; проверены восстановление всех 68 таблиц, последовательности и
  сохранность данных после миграций. Приложение переключено на восстановленную базу, исходная
  сохранена для отката. 17 профильных тестов / 329 assertions PASS; после обновления ещё 17
  тестов / 137 assertions PASS, 3 ожидаемых SQLite SKIP. HTTP/API/SSR smoke PASS, все сервисы
  запущены.
- **Материалы.**

  - [Проверки и порядок восстановления](../docs/DATABASE_MIGRATIONS_2026-10-31.md).

### Компоновка списка коллекций

- **Дата завершения.** 2026-10-30
- **Результат.** Список коллекций приведён к компоновке страницы брендов: сведения и статусы в
  средней колонке, описание под строкой, адаптивное перестроение. Admin lint/format/build, 281
  unit и focused E2E/axe прошли; UI Design Guard принят.
  [Отчёт](../docs/PRODUCT_COLLECTIONS_2026-10-30.md).

### Справочник коллекций брендов

- **Дата завершения.** 2026-10-30
- **Результат.** Отдельный справочник коллекций брендов: Admin CRUD, media/страна, настройка
  категории и необязательное назначение товару. Условный интерьерный блок Client по
  productExample; без коллекции/описания/фото нет секции и пустого отступа. Excel alias/new
  column, поиск/экспорт/clone используют новую связь; старые значения сохранены. После
  защищённого backup и полного restore на разрешённой локальной копии перенесены 6 товаров в 2
  коллекции; повторный запуск — 0 изменений. Backend SQLite 699 tests/4 expected skips,
  PostgreSQL feature 603 tests, concurrency 15 tests; Admin 281 unit/28 E2E; Client
  focused/SSR/responsive и независимый UI Design Guard приняты. Общий Composer audit выявляет
  существующий symfony/mime advisory вне изменения зависимостей.
  [Файлы и проверки](../docs/PRODUCT_COLLECTIONS_2026-10-30.md).

### Упрощение карточки товара

- **Дата завершения.** 2026-10-30
- **Результат.** Карточка товара: удалены консультация, быстрые ссылки и надпись «Целые
  единицы», включая их неиспользуемые props/emits/CSS. Финальное подчёркивание вкладок — по
  `productExample.html`: активная линия 1 px, bottom 0, анимация от центра. Количество всегда
  целое; план дробных количеств отменён в требованиях, UI-kit, README и задачах.
  Typecheck/build/Prettier PASS; полный Client E2E после компактирования — 97 PASS, после
  уточнения подчёркивания — все 8 product E2E PASS; проверены пять ширин. Независимый UI Design
  Guard принял код и снимки, незакрытых P0/P1/P2 нет.

### Разделитель хлебных крошек в карточке товара

- **Дата завершения.** 2026-10-29
- **Результат.** По уточнению владельца разделитель хлебных крошек карточек заменён на `·`
  (окончательный выбор вместо слеша): ProductDetail и правило UI-019 в CLIENT_UI_KIT. Typecheck,
  Prettier, визуальная проверка реальной карточки и независимый UI Design Guard — PASS.

### Контакты в нижней части бокового меню

- **Дата завершения.** 2026-10-29
- **Результат.** Нижняя часть бокового меню приведена к референсу: телефон и email из настроек
  сайта, отдельный редактируемый текст и общие с футером соцсети. Поле «Текст под контактами» в
  «Шапка и навигация → Боковое меню» сохраняется и публикуется через существующий workflow.
  Совместимый header.menu_note, OpenAPI v12.0, без миграций БД. Backend 665 PASS/1 existing
  skip; Admin 274 unit и 28 E2E PASS; Client 84 production E2E и 2 development iframe tests
  PASS; build/typecheck/lint/format и независимый UI Design Guard PASS. Файлы, проверки и
  ограничения: [отчёт](../docs/MENU_CONTACTS_2026-10-29.md).

### Наведение на ссылку в нижней строке подвала

- **Дата завершения.** 2026-10-28
- **Результат.** Уточнение футера: ссылка справа в нижней строке использует тот же hover, что
  ссылки колонок — ink и плавный сдвиг вправо на 4 px за 0.25 s, без подчёркивания. Общий CSS
  SiteFooter, focus/reduced motion сохранены. Client build/typecheck/Prettier и профильные E2E
  2/2 PASS; UI Design Guard accepted.

### Редактируемая навигация и ссылки подвала

- **Дата завершения.** 2026-10-28
- **Результат.** Редактируемый футер: самостоятельная навигация, колонка «Мы в соцсетях» по
  референсу, текст со ссылкой справа в нижней строке. Общий редактор списков, безопасные URL,
  сохранение старых данных без обрезки, независимые черновик/публикация и общий
  публичный/preview SiteFooter. OpenAPI v11.0, миграций БД нет. Backend 656 PASS/1 existing
  skip; Admin 271 unit и 27 E2E PASS; Client 81 E2E PASS; build/typecheck/lint/format и
  независимый UI Design Guard PASS. Подробности и ограничения:
  [отчёт](../docs/FOOTER_LINKS_2026-10-28.md).

### Единая высота изображений меню баннеров

- **Дата завершения.** 2026-10-28
- **Результат.** Изображения «Меню баннеров» имеют одинаковую высоту независимо от пропорций
  файла: HomeMaterialShowcase резервирует прежнюю адаптивную рамку, изображение заполняет её
  через cover без искажения. Правило закреплено в CLIENT_UI_KIT.md. Client
  typecheck/build/format PASS, профильные E2E 16/16 PASS; четыре баннера проверены в браузере на
  пяти ширинах 320–1280 px, overflow нет. UI Design Guard accepted. API и миграции не затронуты.

### Удаление пояснений в настройках баннеров

- **Дата завершения.** 2026-10-28
- **Результат.** Из настроек «Сетки баннеров» и «Меню баннеров» удалены поясняющие надписи о
  независимом редактировании. Build/typecheck, ESLint, Prettier и E2E обеих форм на пяти ширинах
  PASS; UI Design Guard accepted.

### Тень закреплённой шапки витрины

- **Дата завершения.** 2026-10-28
- **Результат.** Тень sticky-хедера магазина приведена к референсу: после scrollY > 10 px плавно
  появляется 0 8px 30px / 6%, при возврате наверх исчезает за .3 s. Изменены общий
  SiteHeader.vue, tokens.css и правило UI-016 в CLIENT_UI_KIT.md; публичные страницы и preview
  используют одну реализацию. Client typecheck/build/format PASS, полный E2E 79/79 PASS;
  визуально проверены пять ширин 320–1280 px, UI Design Guard accepted. API и миграции не
  затронуты.

### Мобильное меню под шапкой витрины

- **Дата завершения.** 2026-10-28
- **Результат.** Бургер магазина только до 1024 px; dropdown сразу под всей шапкой, включая
  анимацию/sticky scroll/resize и короткий экран. При расширении drawer закрывается с
  освобождением scroll lock и возвратом фокуса видимому логотипу. Client typecheck/build/format
  PASS, полный E2E 79/79 PASS, UI Design Guard accepted.
- **Материалы.**

  - [Изменённые файлы и результаты](../docs/HEADER_MENU_PLACEMENT_2026-10-28.md).

### Стрелка и анимация подменю

- **Дата завершения.** 2026-10-28
- **Результат.** У подменю убрана стрелка только в шапке; в боковом меню сохранена. Оба варианта
  плавно открываются/закрываются за .35 s, боковой список меняет фактическую высоту;
  закрывающиеся ссылки сразу inert, reduced motion сохранён. Client typecheck/build/format PASS;
  полный E2E 77/77, финальный профильный 10/10 PASS; UI Design Guard accepted.
  [Файлы и результаты](../docs/SUBMENU_MOTION_2026-10-28.md).

### Управляемые подменю навигации

- **Дата завершения.** 2026-10-28
- **Результат.** Навигация: опциональное подменю с выбранным владельцем поведением «Только
  раскрытие». В Admin переключатель, вложенные ссылки и порядок; на сайте desktop dropdown и
  mobile drawer, поиск по детям, keyboard/focus и сохранённый Nuxt preview. Скрытые значения
  сохраняются в сессии редактора, API отправляет только активный режим. OpenAPI v10.0,
  существующее меню совместимо, миграции не нужны. Backend: 617 PASS / 1 ожидаемый SQLite SKIP;
  Admin: 268 unit и 26 профильных E2E PASS; Client: 74/74 E2E PASS; реальный Admin/Nuxt iframe
  4/4 и dev iframe 2/2 PASS. Build/type/lint/format/API checks PASS; UI Design Guard accepted.
  Рабочие данные не публиковались, коммит не создавался.
  [Файлы, результаты и ограничения](../docs/NAVIGATION_SUBMENUS_2026-10-28.md).

### Прелоадер закреплённого блока публикации

- **Дата завершения.** 2026-10-28
- **Результат.** Закреплённый блок сохранения/публикации растягивается под прелоадер без
  переноса кнопок при достаточной ширине, оставаясь в пределах окна. Build/lint/format, 256 unit
  и 22 целевых E2E PASS; UI Design Guard accepted. Полный E2E: 681 PASS / 9 FAIL — восемь
  известных Windows baseline differences и один не воспроизведённый при отдельном повторе сбой
  сортировки товаров.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/STICKY_ACTIONS_LOADING_2026-10-28.md).

### Ссылки и примечания меню баннеров

- **Дата завершения.** 2026-10-27
- **Результат.** У каждого баннера «Меню баннеров» собственные ссылка и примечание.
  Неиспользуемые поля скрыты: краткое описание — в меню, подробное — в сетке; данные сохранены,
  пустые скрытые поля не мешают создавать баннеры. Панель открывает URL по клику/Enter без
  плашки «Смотреть», вкладки только выбирают баннер. Старый общий текст сохранён отдельными
  примечаниями; миграция применена локально после encrypted backup/restore. Admin 256 unit / 11
  E2E, Client 67 E2E, PostgreSQL feature 485 и backend 581 PASS (1 SQLite SKIP); UI Design Guard
  accepted.
- **Материалы.**

  - [Файлы и проверки](../docs/MENU_BANNER_DETAILS_2026-10-27.md).

### Ссылки в сетке баннеров

- **Дата завершения.** 2026-10-27
- **Результат.** Для каждого баннера «Сетки баннеров» добавлена необязательная ссылка. По
  замечанию владельца восстановлена прежняя всплывающая плашка «Смотреть»; она сохраняет
  исходный вид и появляется при hover/focus кликабельной карточки. Переход использует
  собственный адрес, существующее наведение сохранено; привязки к «Меню баннеров» нет. Валидация
  URL, черновики/публикация, SSR/клавиатура/preview проверены. Admin 255 unit / 10 E2E,
  PostgreSQL 32 теста PASS; UI Design Guard accepted. Миграция БД не нужна.
- **Материалы.**

  - [Файлы и проверки](../docs/GRID_BANNER_LINKS_2026-10-27.md).

### Раздельные настройки сетки и меню баннеров

- **Дата завершения.** 2026-10-27
- **Результат.** Разделён контент блоков «Сетка баннеров» и «Меню баннеров». Меню хранит
  собственные элементы/изображения/порядок и работает без сетки. Старое наполнение сохранено
  отдельными копиями черновиков и публикаций; миграция применена локально после encrypted
  backup/restore проверки. Backend 570 PASS / 1 SKIP, Admin unit 254 и E2E 30 PASS, Client E2E
  61 PASS.
- **Материалы.**

  - [Решение, файлы и проверки](../docs/HOME_BANNER_BLOCKS_SPLIT_2026-10-27.md).

### Исправление пустого URL изображения блока

- **Дата завершения.** 2026-10-27
- **Результат.** Исправлено падение настроек блоков главной при `image_url: null`. Общий UiInput
  безопасно отображает nullable API-поля без ложных изменений черновика; проверены повторные
  переключения, сохранение и перезагрузка, пять responsive ширин и axe. 252 unit PASS, UI Design
  Guard accepted. Полный E2E и известные Windows baseline расхождения зафиксированы в
  [отчёте](../docs/HOME_BLOCK_SWITCH_FIX_2026-10-27.md).

### Компактные формы редактора страниц

- **Дата завершения.** 2026-10-27
- **Результат.** Компактные формы вкладки «Страницы»: MediaImageEditor с одним фото 80×80,
  штатной загрузкой и увеличением; компактные описания, список блоков и баннеров. UI-kit
  расширен opt-in UiTextarea compact. Build/lint/format и 249 unit PASS; полный E2E/visual — 679
  PASS + один timeout, успешный отдельный повтор с прежними assertions и timeout. UI Design
  Guard accepted.
- **Материалы.**

  - [Отчёт](../docs/PAGES_COMPACT_FORMS_2026-10-27.md).

### Секции редактора страниц

- **Дата завершения.** 2026-10-26
- **Результат.** Вкладка «Страницы» оформлена секциями в стиле шапки и подвала:
  порядок/настройки блоков, параметры/текст/публикация, индексация/SEO/Open Graph. Сохранены
  черновики, файлы, guards и закреплённые действия. Build/lint/format, 247 unit и 37 профильных
  E2E PASS; responsive/axe и UI Design Guard accepted.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/PAGES_EDITOR_SECTIONS_2026-10-26.md).

### Отдельная страница уведомлений Admin

- **Дата завершения.** 2026-10-26
- **Результат.** Колокольчик открывает отдельную страницу уведомлений: «Заказы»/«Обращения»
  слева, новые записи справа; на мобильном разделы сверху. Общее состояние и счётчики,
  пагинация, права, retry и переход к конкретным записям. Lint/format/build, 247 unit и 50
  профильных E2E PASS; UI Design Guard accepted. Полный E2E: 672 PASS / 8 ранее зафиксированных
  Windows screenshot mismatches; эталоны не менялись.
  [Файлы и проверки](../docs/ADMIN_NOTIFICATIONS_PAGE_2026-10-26.md).

### Закрепление действий сохранения и публикации

- **Дата завершения.** 2026-10-26
- **Результат.** Кнопки сохранения черновика и публикации в редакторе страниц и «Общем
  оформлении» закрепляются под шапкой при прокрутке и возвращаются в toolbar без скачка.
  Build/lint/format, 248/248 unit и 42/42 профильных production E2E PASS; responsive/axe
  320–1280 px и независимый UI Design Guard accepted. Полный E2E первого этапа: 657 PASS / 8
  Windows screenshot mismatches на других маршрутах; эталоны не менялись.
  [Файлы, проверки и ограничения](../docs/CONTENT_STICKY_ACTIONS_2026-10-26.md).

### Автоматическая подпись подвала

- **Дата завершения.** 2026-10-26
- **Результат.** Нижняя левая подпись подвала стала нередактируемой:
  `© <текущий год> AgatCeramic` формируется сервером по `APP_TIMEZONE`. Legacy raw текст
  сохранён; оба PATCH alias игнорируют его подмену. Admin исключает поле из отправки и не
  создаёт ложных dirty-состояний при смене года. 28 API/OpenAPI, 5 PostgreSQL, 248 Admin unit и
  16 E2E PASS; PHPStan/Pint/build/lint/format PASS, UI Design Guard accepted. Composer audit
  недоступен из-за тайм-аута Packagist.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/FOOTER_COPYRIGHT_2026-10-26.md).

### Секции редактора подвала

- **Дата завершения.** 2026-10-26
- **Результат.** Редактор «Подвала» оформлен так же, как утверждённая шапка: секции «Слоган»,
  «Ссылки «Исследовать»», «Текстовый блок», «Нижняя строка». Поля и CRUD сохранены;
  build/lint/format/diff, 245/245 unit и 16/16 Appearance E2E PASS. Responsive/axe 320–1280 px и
  live UI 1440 px проверены; UI Design Guard accepted.
- **Материалы.**

  - [Файлы и результаты проверки](../docs/CONTENT_FOOTER_SECTIONS_2026-10-26.md).

### Секции редактора шапки и навигации

- **Дата завершения.** 2026-10-26
- **Результат.** «Контент → Общее оформление → Шапка и навигация»: реализован выбранный
  владельцем первый вариант с секциями «Верхняя строка», «Логотип», «Навигация». Логотип
  использует утверждённый `UiFileDropzone`, права media и pending guards сохранены.
  Build/lint/format, 245/245 unit и 37/37 профильных E2E PASS; полный набор 658/659,
  единственный тайм-аут неизменённого SEO-сценария прошёл отдельным повтором 1/1. Responsive/axe
  320–1440 px, UI Design Guard accepted.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/CONTENT_HEADER_SECTIONS_2026-10-26.md).

### Перенос длинной навигации в шапке

- **Дата завершения.** 2026-10-26
- **Результат.** Меню в хедере по визуальному референсу: снято скрытие всей desktop-навигации
  при пяти и более ссылках; длинное меню переносится и прокручивается в ограниченной области
  шапки. Управление названиями, ссылками и порядком сохранено в «Контент → Общее оформление →
  Шапка и навигация», добавлено пояснение публикации. Client 51/51 E2E, Admin 15/15 профильных
  E2E и 242/242 unit, обе сборки, typecheck/lint/format/diff PASS; независимый UI Design Guard
  accepted.
- **Материалы.**

  - [Изменённые файлы, проверки и ограничения](../docs/HEADER_NAVIGATION_2026-10-26.md).

### Подсказки полей Admin у значка «!»

- **Дата завершения.** 2026-10-22
- **Результат.** Общие подсказки Admin `UiField help` перенесены к иконке «!» справа от label:
  hover/focus/tap, Escape/outside, доступный portal; ошибки inline. 242 unit и build/lint/format
  PASS, 14/14 профильных macOS E2E PASS; Linux полный 656/657, оставшийся test-only locator
  исправлен и repeat 1/1 PASS. UI Guard accepted, 10 Darwin/Linux baseline приняты; палитра
  сохранена.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/ADMIN_FIELD_HELP_2026-10-22.md).

### Элементы управления годом в календаре

- **Дата завершения.** 2026-10-22
- **Результат.** Убраны нативные стрелки поля года `UiMonthPicker`: сохранены собственные
  кнопки, ручной ввод и диапазон 1900–9998. UI-kit обновлён; 237 unit и 9 целевых E2E PASS, UI
  Guard accepted. Полный E2E выявил несоответствия visual baseline и контраста вне этой правки;
  результаты и исправление старого теста мобильных вкладок отражены в
- **Материалы.**

  - [отчёте](../docs/ADMIN_CONTACTS_MONTHLY_STATISTICS_2026-10-22.md).

### Фильтр статусов обращений на узком экране

- **Дата завершения.** 2026-10-22
- **Результат.** На странице обращений статусы переключаются через `UiSelect` до 1024 px; на
  широких экранах остаются вкладки. Счётчики и выбранный фильтр сохраняются при resize.
  Lint/format/build, 237 unit и 16 E2E PASS; браузерная проверка 320–1280 px и независимый UI
  Design Guard accepted.
- **Материалы.**

  - [Подробности](../docs/ADMIN_CONTACTS_MONTHLY_STATISTICS_2026-10-22.md).

### Миграция индексации при создании CMS-страницы

- **Дата завершения.** 2026-10-22
- **Результат.** Устранена 500 при создании CMS-страницы: применена оставшаяся миграция
  `add_page_indexing`, добавляющая `pages.is_indexable`. Pending migrations нет; создание через
  service проверено с откатом, PostgreSQL page tests 8/8 PASS. Код не менялся.
  [Контекст и проверки](../docs/SITE_REQUEST_EMAILS_2026-10-22.md).

### Раздельные письма по заявкам сайта

- **Дата завершения.** 2026-10-22
- **Результат.** Исправлена почта заявок сайта: partner/email создают независимые уведомление на
  «Email для уведомлений» и фирменное подтверждение отправителю. Телефон и партнёрская почта в
  настройках переставлены, email выровнены в колонку. Backend 560 tests/1 skip, PostgreSQL 33,
  real Redis worker 142 assertions PASS; Admin 237 unit и settings E2E 3/3 PASS; UI Guard
  accepted. SMTP в локальном окружении настроен, адрес уведомлений сохранён. После проверки
  VPN/фильтра владелец подтвердил получение; все пять доставок `sent`, последняя партнёрская
  пара прошла с первой попытки.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/SITE_REQUEST_EMAILS_2026-10-22.md).

### Месячная статистика обращений

- **Дата завершения.** 2026-10-22
- **Результат.** Месячная статистика обращений по референсу: четыре показателя, сравнение с
  предыдущим календарным месяцем и общий календарь месяца/года; раскладка 4/2/1. По уточнению
  владельца завершённые/отклонённые считаются по текущему статусу среди поступивших в выбранном
  месяце обращений. Шапка таблицы закрепляется под хедером при прокрутке документа, как у
  товаров. Build/lint/format и 237 Admin unit PASS; backend suite551 tests/6186 assertions (1
  ожидаемый skip), isolated PostgreSQL14 tests PASS; Linux15/15 E2E PASS, Windows651/654 PASS с
  тремя известными pixel-разницами вне обращений. Независимый UI Guard accepted; восемь contacts
  baseline приняты до обновления.
- **Материалы.**

  - [Файлы, семантика и проверки](../docs/ADMIN_CONTACTS_MONTHLY_STATISTICS_2026-10-22.md).

### Уточнения таблицы и карточки обращений

- **Дата завершения.** 2026-10-22
- **Результат.** Восемь уточнений страницы обращений: таблица в контейнере без бордера
  пагинации, overlay без сдвига страницы, иконки и серая подложка сообщения, утверждённые пять
  цветов статусов, реальные цветные итоги трёх рабочих вкладок, nowrap бейджей и плавная панель
  с reduced motion. Исправлен двойной Escape. Build/lint/format и 230 unit PASS; Windows contact
  E2E 37/37 и Linux 18/18 PASS; backend counts и read-only PostgreSQL aggregate PASS.
  Независимый UI Guard accepted.
- **Материалы.**

  - [Подробные проверки и ограничения полного Windows прогона](../docs/ADMIN_CONTACTS_REDESIGN_2026-10-22.md).

### Рабочая область обращений

- **Дата завершения.** 2026-10-22
- **Результат.** Обращения переработаны по выбранному владельцем варианту 2: статусные вкладки,
  фильтры, таблица и правый инспектор. Порядок обработки объясняется действиями и подсказками;
  конечные статусы требуют подтверждения. Граф статусов сохранён, новый workflow API совместим с
  прежним контрактом. Admin build/lint/format, 226 unit, backend 13 tests, финальные профильные
  Windows E2E 34/34 и Linux 15/15 PASS. UI Guard accepted; обновлены только контактные
  Windows/Linux snapshots. Полный Windows прогон и известные визуальные ограничения описаны в
- **Материалы.**

  - [отчёте](../docs/ADMIN_CONTACTS_REDESIGN_2026-10-22.md).

### Счётчики новых обращений и заказов

- **Дата завершения.** 2026-10-22
- **Результат.** Счётчики Admin по референсу: красно-белый общий primitive у колокольчика и
  пунктов «Обращения»/«Заказы», включая компактное меню. Считаются все записи `new` по
  permissions, bell показывает сумму. После успешного сохранения статуса пересчёт запускается
  сразу, старый фоновый ответ игнорируется. Build/lint/format и 214 unit PASS, итоговые
  профильные E2E 13/13 PASS; UI Design Guard accepted. В полном прогоне остаются три известные
  Windows pixel-разницы SKU/permission glyphs; baselines сохранены.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/ADMIN_NOTIFICATION_COUNTERS_2026-10-22.md).

### Уведомления об успешной отправке заявки

- **Дата завершения.** 2026-10-21
- **Результат.** Общие уведомления успеха Client по референсу: заявки на звонок и партнёрство
  показывают нижний toast; ошибки оставлены inline. Callback закрывается штатно, Partner очищает
  и сохраняет форму. Typecheck/build/format PASS; полный E2E 48 PASS + исправленный responsive
  assertion 1 PASS на пяти ширинах. Независимый UI Design Guard accepted, normal/reduced motion
  проверены.
- **Материалы.**

  - [Изменённые файлы и результаты](../docs/CLIENT_SUCCESS_NOTIFICATIONS_2026-10-21.md).

### Настройки клиентской, партнёрской и внутренней почты

- **Дата завершения.** 2026-10-21
- **Результат.** В настройках разделены клиентская, партнёрская и внутренняя почта.
  Callback-письма получают адрес из `notification_email`, без fallback на ADMIN_EMAIL;
  внутренний адрес исключён из публичного API. Клиентская почта сохранена и перенесена в
  начальный адрес уведомлений. Создана `/cooperation`: форма сохраняет обращения типа «Партнёр»,
  партнёрский адрес заполняется отдельно в настройках. Backend 529 PASS/1 SKIP, PostgreSQL 20
  PASS, Redis worker PASS, Admin 201 unit PASS; settings/baseline Windows и Linux 4/4 PASS,
  Client полный E2E 45/45 PASS. UI Design Guard accepted. Composer audit повторно недоступен по
  timeout Packagist.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/SITE_EMAIL_DESTINATIONS_2026-10-21.md).

### Восстановление отправки формы обратного звонка

- **Дата завершения.** 2026-10-21
- **Результат.** Исправлена отправка обратного звонка с сайта (CSRF 419). По окончательному
  указанию владельца форма содержит только телефон и необязательное имя; письмо отправляется
  только на `ADMIN_EMAIL`. Durable queue сохраняет заявки при сбое почты/Redis; колокольчик
  Admin показывает новые обращения и открывает нужную карточку. Миграция применена, локальные
  сервисы восстановлены. Backend 524 PASS/1 SKIP, PostgreSQL 12 PASS, Redis worker PASS, Admin
  200 unit PASS, Client callback/phone 10 E2E PASS. Полный Admin E2E: 636 PASS и три исходных
  snapshot-расхождения, побайтно воспроизведённые на HEAD. UI Design Guard PASS.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/CALLBACK_NOTIFICATIONS_2026-10-21.md).

### Компактная поисковая полоса витрины

- **Дата завершения.** 2026-10-21
- **Результат.** Поиск Client заменён пробной компактной полосой под sticky header на всю ширину
  окна. После уточнений владельца: placeholder по названию/коллекции/ артикулу, текст 15/400,
  без underline/close, тонкая очистка UiIconButton plain, padding 12/8 px. Результаты после
  ввода; Escape/фон/focus/motion сохранены. UI-010 закреплён в UI-kit/AGENTS.
  Build/typecheck/format, полный E2E 40/40 PASS; UI Design Guard accepted.
- **Материалы.**

  - [Файлы и проверки](../docs/CLIENT_SEARCH_STRIP_2026-10-21.md).

### Восстановление локальной сборки Docker Compose

- **Дата завершения.** 2026-10-21
- **Результат.** Восстановлен локальный запуск `docker compose up --build -d`: недоступный PECL
  заменён официальным архивом PhpRedis 6.3.0 с SHA-256; Admin `/app/.tmp` изолирован через tmpfs
  от накопленных host QA artifacts, которые блокировали HTTP Vite. Все семь сервисов работают,
  PostgreSQL/Redis healthy; Client, Admin, Admin main/CSS и API health отвечают HTTP 200.
  Подключения Laravel к PostgreSQL/Redis и статус миграций проверены без reset. Изменены
  `compose.yaml`, `infrastructure/docker/backend/Dockerfile`,
  [`infrastructure/README.md`](../infrastructure/README.md), [`docs/REDIS.md`](../docs/REDIS.md)
  и этот индекс; API и UI не менялись.

### Кнопки поиска и корзины в шапке

- **Дата завершения.** 2026-10-21
- **Результат.** В хедер Client добавлены поиск и корзина перед кнопкой меню по референсу
  exampleSite.html. Поиск открывает существующую панель разделов; корзина пока неактивна по
  указанию владельца. UiIconButton и UI-009 закрепляют общие состояния и адаптивность.
  Build/typecheck/format и 39/39 production E2E PASS; независимый UI Design Guard accepted.
  [Файлы и проверки](../docs/CLIENT_HEADER_ACTIONS_2026-10-21.md).

### Текстовый логотип без дополнительного знака

- **Дата завершения.** 2026-10-20
- **Результат.** Владелец отменил маленький знак: UiWordmark оставляет только текст AGATCERAMIC
  в шапке, меню и подвале. UI-008/AGENTS и проверка UI-kit обновлены. Build/typecheck/format, 17
  релевантных E2E и финальный wordmark-тест PASS; независимый UI Design Guard accepted.
  [Результат](../docs/CLIENT_WORDMARK_2026-10-20.md).

### Маленький знак рядом с текстовым логотипом

- **Дата завершения.** 2026-10-20
- **Результат.** Вместо ° у текстового AGATCERAMIC — маленький logo.svg сверху справа. Общий
  UiWordmark используется в шапке, меню и подвале; UI-008 закреплён в каталоге UI-kit и Client
  AGENTS. Build/typecheck/format и 17 адресных E2E PASS; независимый UI Design Guard accepted.
  [Файлы и проверки](../docs/CLIENT_WORDMARK_2026-10-20.md).

### Стабильная ширина витрины при открытии панелей

- **Дата завершения.** 2026-10-20
- **Результат.** Устранён сдвиг Client при исчезновении/возврате scrollbar: общий
  scrollbar-gutter:stable и minimum body в пределах доступной ширины. Реально воспроизведены 15
  px сдвига и classic320 overflow; исправления защищены тестами на пяти ширинах и короткой
  странице. UI-007 закреплён в UI-kit/AGENTS. Build/typecheck/format, 37 production E2E PASS;
  независимый UI Design Guard accepted.
  [Файлы и проверки](../docs/CLIENT_SCROLLBAR_STABILITY_2026-10-20.md).

### Анимации меню, поиска и диалогов

- **Дата завершения.** 2026-10-20
- **Результат.** Плавные Client menu/search/modal и backdrop по `exampleSite.html`: общие
  motion-токены и CSS, последовательные пункты меню, симметричное закрытие, reduced motion без
  задержек. Native modality/scroll lock удерживаются до конца; быстрое переключение панелей и
  «Готово» покрыты регрессиями. UI-006 внесён в UI-kit. Build/typecheck/format, 35 production /
  2 dev E2E PASS; независимый UI Design Guard accepted.
  [Файлы и проверки](../docs/CLIENT_OVERLAY_MOTION_2026-10-20.md).

### Общая кнопка закрытия панелей витрины

- **Дата завершения.** 2026-10-20
- **Результат.** Общий Client `UiCloseButton` для меню, поиска и callback; единые
  иконка/default/hover/disabled. Каталог компонентов и реестр утверждённых уточнений владельца в
  CLIENT_UI_KIT; обязательное чтение/обновление и запрет локальных копий закреплены в Client
  AGENTS и UI review. Build/typecheck/format, 31 production E2E, 2 dev E2E при повторе, три
  дополнительных UI-kit повтора PASS; независимый UI Design Guard accepted.
  [Файлы и проверки](../docs/CLIENT_UI_REUSE_2026-10-20.md).

### Вид активных полей витрины

- **Дата завершения.** 2026-10-20
- **Результат.** Активные текстовые поля Client приведены к footer «Ваш e-mail» из
  `exampleSite.html`: тонкая ink-граница без внешнего outline/тени, переход 0.3 s. Общий паттерн
  для формы и поиска; click/Tab и reduced motion сохранены. Client build/typecheck/format и 30
  production E2E PASS; UI Design Guard accepted.
- **Материалы.**

  - [Файлы и проверки](../docs/CALLBACK_UI_REFINEMENTS_2026-10-20.md).

### Порядок контактов в верхней строке

- **Дата завершения.** 2026-10-20
- **Результат.** Уточнён порядок контактов: «заказать звонок» со строчной буквы, email, телефон;
  разделители и стили сохранены. Client build/typecheck/format и 10 адресных E2E PASS, ширины
  320–1280 px проверены; независимый UI review по коду accepted. Актуальные правила — в
  `docs/CLIENT_UI_KIT.md`.

### Подпись «Заказать звонок» и начальный фокус панелей

- **Дата завершения.** 2026-10-20
- **Результат.** «Заказать звонок» с прописной буквы и без подчёркивания; между контактами
  разделители `·`. Начальный фокус формы, меню и поиска на контейнере без обводки; клавиатурная
  навигация и возврат фокуса сохранены. Правила Client обновлены. Client 30 production / 2
  development E2E, typecheck/build/format PASS; независимый UI Design Guard accepted.
  [Файлы и проверки](../docs/CALLBACK_UI_REFINEMENTS_2026-10-20.md).

### Единый телефон и маска ввода

- **Дата завершения.** 2026-10-20
- **Результат.** Единый телефон: верхняя строка по `exampleSite.html` (текст слева, контакты
  справа), один телефон настроек, маска `+7 (XXX) XXX-XX-XX` в Client/Admin, каноническое
  хранение/API `+7XXXXXXXXXX`, форматированный вывод заказов/обращений/ магазинов и поиск.
  Правила закреплены в AGENTS/UI-kit, OpenAPI v6.0 и migration plan. Client 29+2 E2E, Admin 188
  unit и телефонные E2E, PostgreSQL адресные 28 PASS; общие прогоны и известные ограничения,
  UI-ревью и файлы — [в отчёте](../docs/PHONE_STANDARD_2026-10-20.md). Рабочие данные не
  требовали преобразования.

### Верхняя строка и форма обратного звонка

- **Дата завершения.** 2026-10-20
- **Результат.** Верхняя строка шапки: «Заказать звонок», первый телефон и email из настроек
  сайта; модальная форма создаёт существующие callback-обращения. Редактор контента сохраняет
  правый текст и поясняет источник левого блока. Client 25 production / 2 development E2E, Admin
  165 unit / 55 E2E, backend 7 tests, typecheck/build/lint/format PASS; независимый UI Design
  Guard accepted. API и миграции сохранены. [Отчёт](../docs/CALLBACK_TOPBAR_2026-10-20.md).

### Исправление пустого изображения Open Graph

- **Дата завершения.** 2026-10-20
- **Результат.** Исправлено падение SEO-вкладки при `og_image_url: null`: nullable API-тип
  отражён в Admin DTO, поле получает пустую строку только для отображения. Модель/медиа не
  мутируют при открытии. Реальный nullable fixture и два regression теста закрывают пропуск
  предыдущей проверки. Admin 165 unit / 21 E2E, lint/format/build PASS.
  [Подробности](../docs/PAGE_SEO_INDEXING_2026-10-20.md).

### Индексация и SEO контентных страниц

- **Дата завершения.** 2026-10-20
- **Результат.** Индексация и SEO контентных страниц: новые страницы по умолчанию noindex,
  чекбокс создания/SEO, метаданные всех страниц, публикация snapshot, произвольные Nuxt slug,
  sitemap и robots.txt. Существующие страницы сохранены. Backend SQLite 495 PASS / 1 SKIP,
  PostgreSQL 415 PASS; Admin 163 unit / 21 E2E; Client 20 production / 2 dev E2E; UI Design
  Guard approved. Локальная миграция применена.
  [Поведение, файлы и проверки](../docs/PAGE_SEO_INDEXING_2026-10-20.md).

### Исправление сохранения слайдера страницы «О нас»

- **Дата завершения.** 2026-10-19
- **Результат.** Исправлен 422 при сохранении слайдера на странице «О нас»: Form Request страниц
  сохраняет пустые необязательные тексты строками после middleware. Backend: 489 PASS / 1
  PostgreSQL-only SKIP; Pint/architecture/PHPStan PASS. Composer audit ограничен таймаутом
  Packagist. [Причина, файлы и проверки](../docs/PAGE_SLIDER_422_FIX_2026-10-19.md).

### Редизайн списка товаров Admin

- **Дата завершения.** 2026-10-19
- **Результат.** Редизайн списка товаров по утверждённой «Рабочей таблице»: раскрывающиеся
  фильтры, метки условий, отдельная сортировка, SKU/артикул вместе, даты в карточке и компактные
  действия строки. Сохранены API, счётчики, CRUD, экспорт и permissions. Build/lint/format, 159
  unit и проверки товаров — PASS; UI Design Guard — accepted. Полный Windows E2E: 622/626 PASS;
  четыре прежних несовпадения эталонов Content независимо подтверждены и оставлены вне задачи.
  Обновлены только пять одобренных Windows product baseline.
- **Уточнения.**

  - Последующее уточнение владельца: категория, бренд и распродажа стоят в одном ряду на desktop
    без видимых labels; доступные имена и переносы сохранены. Служебная подсказка об
    автоприменении удалена по указанию владельца. Проверки уточнения: build/lint/format, 159
    unit и 16 целевых E2E — PASS; независимый UI Design Guard — accepted.

  - Уточнение таблицы: голубые бейджи категорий `additional`, центрирование категории и статуса,
    колонка действий по содержимому. Build/lint/format, 159 unit и 11 целевых production E2E —
    PASS. Независимый UI Design Guard принял уточнение колонок.

  - Следующее уточнение: основной список по 50 товаров, активность внутри раскрывающихся
    фильтров. Build/lint/format, 159 unit и 17 production E2E — PASS; проверены страницы 50+1,
    сброс страницы при фильтрации и сохранение меток. Независимый UI Design Guard принял перенос
    активности и пагинацию.

  - Расположение активности уточнено: общий ряд с категорией, брендом и распродажей от 1024 px;
    узкие экраны сохраняют переносы. Build/lint/format, 159 unit и 17 production E2E — PASS.
    Общий ряд принят UI Design Guard после устранения сжатия select при крупных счётчиках;
    дополнительный stress E2E на 1024 px — PASS.

  - Browser-уточнение: промежутки между четырьмя фильтрами равны 16 px, сегменты по содержимому,
    свободная ширина отдана select. Build/lint/format, 159 unit, responsive/axe и проверка
    крупных счётчиков — PASS. Равномерные промежутки приняты независимым UI Design Guard.

  - Browser-исправление: «Все» в обоих переключателях не сжимается и остаётся одной строкой.
    Build/lint/format, 159 unit и 20 production E2E — PASS, включая viewport 1035 px и геометрию
    текста на восьми ширинах. Независимый UI Design Guard принял исправление переноса.

  - Следующее browser-исправление: названия категорий в бейджах переносятся по пробелам, слово
    «Керамогранит» не дробится. Build/lint/format, 159 unit и 21 production E2E — PASS;
    проверены восемь ширин, включая 1035 px, и длинная неразрывная категория без перекрытия
    соседних ячеек. Независимый UI Design Guard принял перенос категорий по словам.

- **Материалы.**

  - [Изменённые файлы, результаты и ограничения](../docs/ADMIN_PRODUCTS_REDESIGN.md).

### Размер диалога добавления страницы

- **Дата завершения.** 2026-10-17
- **Результат.** Окно добавления страницы: после уточнения владельца аккуратная высота по
  содержимому с ограничением 90dvh, ширина до 768 px, вертикальная прокрутка содержимого без
  перекрытия подвалом и доступные кнопки «Отмена» / «Сохранить» в одном ряду. Изменены
  PageFormDialog и pages E2E. Build/typecheck/lint/format, 158 unit и 3 целевых E2E — PASS; UI
  Design Guard принял live и responsive captures без P1/P2.
- **Материалы.**

  - [Подробности](../docs/ADMIN_CONTENT_REDESIGN.md#окно-добавления-страницы).

### Локальная диагностика предпросмотра черновиков

- **Дата завершения.** 2026-10-17
- **Результат.** Предпросмотр сохранённых черновиков: исправлена локальная конфигурация
  CORS/Sanctum в `backend/.env` (добавлен только Nuxt `localhost:3000`) и перезапущен backend. В
  текущей сессии проверены главная, контакты, о нас и каталог без заглушек. ContentPreviewTest —
  6 PASS / 154 assertions; анонимный доступ остаётся 401, посторонний origin не получает
  CORS-разрешения. [Диагностика](../docs/ENVIRONMENT.md#local-saved-draft-preview-cors-and-401).

### TASK-C006 — Рабочая область контента «Инспектор»

- **Дата завершения.** 2026-10-17
- **Результат.** «Контент» и «Общее оформление» по третьему варианту «Инспектор»: вся доступная
  ширина, список слева, вкладки посередине, Nuxt-preview около половины экрана. По Browser
  annotations переключатель разделов, заголовок и действия объединены в один ряд в общем
  контейнере 1280 px; между разделами и заголовком добавлен вертикальный разделитель по второму
  референсу. Сохранение/публикация и pending/upload guards сохранены. Build/lint/format, 158
  unit, целевые E2E и 24 real-Nuxt preview — PASS; независимый UI Design Guard принял результат
  и четыре macOS content baseline. Общий E2E имеет прежние visual/contrast/tooltip ограничения
  на других экранах, воспроизведённые на чистом HEAD.
  [Файлы, проверки и ограничения](../docs/ADMIN_CONTENT_REDESIGN.md).

### Лента журнала аудита по дням

- **Дата завершения.** 2026-10-16
- **Результат.** Журнал аудита, этап 2: утверждённая «Лента по дням», группировка по Москве,
  сотрудник/объект/SKU, краткие итоги и раскрываемые «Было / Стало». Фильтры, серверная
  пагинация и API сохранены. Build/lint/format, 158 unit, 22 целевых production E2E в Windows и
  22 в Linux Compose — PASS. Независимый UI Design Guard принял результат; audit-only snapshots
  Windows/Linux обновлены после просмотра.
  [Файлы и ограничения проверки](../docs/ADMIN_AUDIT_TIMELINE.md).

### Детализация событий журнала аудита

- **Дата завершения.** 2026-10-16
- **Результат.** Содержательный журнал аудита, этап 1: before/after и снимки каталога,
  фотографий, объединений, справочников, сотрудников и ролей; импорт/экспорт с исходным
  инициатором, результатами и `import_id`. API-структура сохранена, описания доступны через
  существующий `details`; редизайн не выполнялся. Windows backend: 488 тестов / 1
  PostgreSQL-only skip; PostgreSQL feature 407/407 и immutability/concurrency 14/14. PHPStan,
  Pint, architecture и OpenAPI compatibility — PASS. Composer audit сообщил advisory для прежней
  зависимости symfony/http-foundation при Packagist timeout.
- **Материалы.**

  - [Изменённые файлы, покрытие и ограничения](../docs/AUDIT_TRAIL_ENRICHMENT.md).

### Рабочая область «Команда и доступ»

- **Дата завершения.** 2026-10-16
- **Результат.** «Команда и доступ», выбранное сочетание 3+2: карточки сотрудников, боковой
  выбор роли и сгруппированные права; справочник прав встроен в раздел. Сохранены адреса страниц
  и независимые permissions, исправлен запрос обновления системной роли по действующему API.
  Build, lint/format, 153 unit, 12 новых E2E, 36 baseline/responsive проверок — PASS; UI Design
  Guard и code review приняты. Полный Windows E2E: 604/605 PASS; один tooltip-тест товаров
  прошёл отдельный повтор.
- **Материалы.**

  - [Изменённые файлы, результаты и ограничения](../docs/ADMIN_TEAM_ACCESS_REDESIGN.md).

### Единый сегментированный переключатель

- **Дата завершения.** 2026-10-15
- **Результат.** Единый сегментированный переключатель по референсу владельца: светлая подложка,
  белый выбранный сегмент с синей нижней линией, счётчики текстом. Он применяется в импорте и
  обоих фильтрах товаров; старый контурный вариант удалён из приложения и UI-kit. Build,
  lint/format, 147 unit и 592 Windows E2E — PASS; UI Design Guard одобрил реализацию и пять
  обновлённых Windows эталонов.
- **Материалы.**

  - [Изменённые файлы, проверки и платформенные ограничения](../docs/ADMIN_SEGMENTED_CONTROL_2026-10-15.md).

### Компактные вкладки выбора типа импорта

- **Дата завершения.** 2026-10-15
- **Результат.** Переключатель типа загрузки в `/products/import` сужен по содержимому: 341 px
  на viewport 1212 px, на 320 px — 288 px с переносом подписей. Изменены `UiSegmentedTabs.vue`
  (опциональный `fitContent`), `ProductImportWorkspace.vue`, `components/shared/UI_KIT.md` и
  `tasks/DONE.md`. Build, Admin lint/format, 148 unit-тестов и независимый UI Design Guard —
  PASS. Полный Windows E2E: 587/592 PASS; пять visual baseline failures в
  `adminBaseline.spec.ts` — `/products` default/loading/forbidden/empty/error — также
  воспроизведены с исходными HEAD-версиями обоих изменённых Vue-компонентов. Все пять actual PNG
  совпадают побайтно до/после правки; эталоны не обновлялись. Свежие скриншоты и размеры:
  `frontend/admin/.tmp/import-tabs-review/`; полный прогон: `frontend/admin/test-results/`,
  контроль HEAD: `frontend/admin/.tmp/head-baseline-results/`. Backend, миграции и API не
  менялись.

### Пропорциональная ширина столбцов товаров

- **Дата завершения.** 2026-10-15
- **Результат.** Столбцы товаров Admin распределены пропорционально ширине таблицы:
  «Наименование» — 23%, остальные колонки растут вместе с окном. Сохранены локальная прокрутка,
  закрепление и полный перенос названий. Обновлены `ProductEditor.vue`, существующая
  E2E-проверка `productWorkspace.spec.ts` и
  [`план Admin`](../docs/ADMIN_SELLER_REDESIGN_PLAN.md). Build, lint, format, 148 unit-тестов и
  61 релевантный E2E-сценарий (320–2560 px, axe) пройдены; независимый UI Design Guard одобрил
  результат. Unit runtime использовал временную папку внутри workspace из-за sandbox EPERM в
  системном TEMP; браузерные проверки — отдельный preview-server для обхода зависания Windows
  webServer teardown. Backend, миграции и API-контракт не менялись.

### Рабочая область категорий

- **Дата завершения.** 2026-10-15
- **Результат.** Категории переведены на компоновку «навигация слева, подробности справа» по
  образцу характеристик. Иерархия, поиск, URL-выбор, переходы к родителю/подкатегориям и
  мобильный выбор; существующие формы сохранены. UI Design Guard принял реализацию и четыре
  Windows snapshots. Unit 148/148, целевые E2E 58/58, контрольные baseline/regression 65/65,
  lint/format/build PASS. Полный прогон сохраняет пять ранее известных product snapshot
  failures.
- **Материалы.**

  - [Файлы и результаты](../docs/ADMIN_CATEGORIES_WORKSPACE_REPORT.md).

### Пункт «Характеристики» в меню товаров

- **Дата завершения.** 2026-10-15
- **Результат.** Ссылка «Характеристики» перенесена в колонку «Справочники каталога» меню
  «Товары»; освободившаяся колонка удалена. Сборка и 20 navigation E2E прошли, UI Design Guard
  принял результат.

### Рабочая область характеристик и групп

- **Дата завершения.** 2026-10-15
- **Результат.** Единая рабочая область характеристик и групп — группы слева, подробный список
  справа, быстрые PATCH-тумблеры фильтров и карточки товара с rollback/async guards. Формы как у
  категорий; создание группы из черновика характеристики с сохранением ввода. UI Design Guard
  принял итог. Unit 147/147; целевые E2E 99/99; baseline/responsive 24/24; lint/format/build
  PASS. Полный прогон выявил пять ранее устаревших snapshots товаров; они задокументированы
  отдельно от принятого редизайна.
- **Материалы.**

  - [Файлы, границы и результаты](../docs/ADMIN_ATTRIBUTES_WORKSPACE_REPORT.md).

### Выгрузка товаров в Excel по каталогу или SKU

- **Дата завершения.** 2026-10-15
- **Результат.** Меню «Скачать» на странице товаров — весь каталог в Excel либо товары по
  введённым через запятую SKU. Проверка всех SKU до выгрузки, нормализация ввода, сохранение
  ввода при ошибке; UI Design Guard принял результат. По уточнению владельца меню сжато до
  ширины текста; повторные build и 10 E2E прошли.
- **Материалы.**

  - [Файлы, API и проверки](../docs/ADMIN_PRODUCT_DOWNLOAD_REPORT.md).

## Результаты по этапам

Задачи последних этапов собраны в отдельных разделах. Ранние работы сгруппированы по области
проекта и включают сводные записи с диапазонами задач.

- [Phase 8 — SEO](#phase-8--seo)
- [Phase 9 — Analytics](#phase-9--analytics)
- [Phase 10 — Client](#phase-10--client)
- [Основа проекта и последующие тематические группы](#основа-проекта)

## Phase 8 — SEO

### TASK-100 — Управляемые SEO-метаданные каталога

- **Дата завершения.** 2026-11-27
- **Результат.** Отдельные SEO-метаданные товаров, категорий и брендов, редактор Admin с правом
  `seo.manage` и SSR витрины. Миграция, откат и повторное применение проверены на PostgreSQL 17.
  SQLite: 955 тестов с 8 пропусками. PostgreSQL: 853 feature-теста. Прошли 4 Admin SEO и 45
  Client E2E, OpenAPI и независимое UI-ревью. Четыре визуальных расхождения полного
  Admin-прогона воспроизводятся на исходной ревизии. Уточнение 2026-11-27. По первому референсу
  список и редактор расположены рядом. Сотрудник видит автоматические заголовки, описание и
  изображение, может переопределить отдельное поле или сбросить его, а также свернуть настройки
  Open Graph. Проверены 957 backend-тестов с 8 пропусками и совпадение пяти метаданных редактора
  с SSR товара, категории и бренда. Пройдены 361 Admin unit-тест, 6 целевых браузерных сценариев
  и независимый UI Design Guard на ширинах 320–1280 px. В общем браузерном прогоне прошли 755 из
  759 сценариев. Снимки четырёх расхождений побайтно совпали с исходной ревизией.
  [Операции API](../docs/API.md#seo-каталога) ·
  [Переход на OpenAPI v26.0](../docs/OPENAPI_MIGRATION_PLAN.md#v260--managed-catalog-seo-metadata).

### TASK-101 — Управление каноническими адресами каталога

- **Дата завершения.** 2026-11-30
- **Результат.** В Admin SEO можно посмотреть, переопределить и сбросить canonical товаров,
  категорий и брендов. SSR выводит абсолютный canonical, а sitemap исключает адреса товаров и
  брендов с другим основным путём. Категории в фильтре каталога сохраняют `noindex,follow`.
  Миграция применена, откачена и повторно применена на PostgreSQL 17. Прошли 856 PostgreSQL
  feature-тестов, 951 SQLite-тест с 8 пропусками, 361 Admin unit-тест, 7 Admin и 11 целевых
  Client E2E, UI Design Guard, PHPStan и OpenAPI. Полный Client-прогон отметил 237 сценариев
  успешными и завис при остановке тестовых серверов. `composer audit` выявил 6 предупреждений в
  4 зависимостях из текущего lock-файла. [Операции API](../docs/API.md#canonical-каталога) ·
  [Переход на OpenAPI v27.0](../docs/OPENAPI_MIGRATION_PLAN.md#v270--catalog-canonical-paths).

### TASK-102 — Карта сайта для категорий

- **Дата завершения.** 2026-11-30
- **Результат.** `/sitemap.xml` читает все страницы списка активных категорий и включает только
  адреса с собственным canonical. Сохраняется охват товаров, брендов, коллекций и
  опубликованного индексируемого CMS-контента. Служебные и юридические маршруты исключаются из
  списка CMS. При сбое источника возвращается 503. Прошли 246 Client E2E и HTTP-проверка
  Laravel + Nuxt на изолированных данных, включая разбор XML.
  [Генератор sitemap](../frontend/client/server/routes/sitemap.xml.get.ts).

### TASK-103 — Управление директивами robots

- **Дата завершения.** 2026-11-30
- **Результат.** Admin SEO сохраняет и сбрасывает robots для товаров, категорий и брендов. SSR
  применяет директивы на основных страницах. Sitemap исключает оба режима с `noindex`. В
  `robots.txt` запрещён обход служебного preview и указан sitemap. Миграция robots прошла
  применение, откат и повторное применение на изолированном PostgreSQL 17 с проверкой
  сохранённых SEO-данных. Локально применены ожидавшая миграция canonical и новая миграция
  robots, перезапущен Nuxt и проверены API, SSR, robots.txt и XML с 35 адресами. Прошли 861
  PostgreSQL feature-тест, 956 SQLite-тестов с 8 пропусками, 361 Admin unit, 8 Admin E2E, 247
  Client E2E, независимое UI-ревью, PHPStan и OpenAPI. `composer audit` сообщил о 6
  предупреждениях в 4 зависимостях из текущего lock-файла.
  [Правила индексации](../docs/API.md#правила-индексации-каталога) ·
  [Переход на OpenAPI v29.0](../docs/OPENAPI_MIGRATION_PLAN.md#v290--catalog-robots-directives).

### TASK-104 — Управление постоянными перенаправлениями

- **Дата завершения.** 2026-12-01
- **Результат.** Ручные 301 в Admin с правом `seo.manage` и аудитом. Старые публичные адреса
  товаров, категорий, брендов, коллекций, CMS-страниц и API слайдеров ведут одним переходом к
  актуальному адресу. Nuxt сохраняет параметры запроса, sitemap публикует текущие адреса.
  Миграция применена локально после проверки применения, отката и повторного применения на
  PostgreSQL 17. Прошли 876 PostgreSQL feature-тестов, 971 SQLite-тест (8 пропусков), 361 Admin
  unit, 12 Admin E2E, 261 Client E2E, независимое UI-ревью, HTTP-проверка Laravel + Nuxt,
  PHPStan, Pint и OpenAPI. По уточнению владельца «Редирект» стал четвёртой вкладкой SEO. Список
  и редактор используют общую компоновку SEO, а при уходе с изменённой формы запрашивается
  подтверждение. Прошли 13 целевых браузерных сценариев и независимый UI Design Guard на пяти
  ширинах. [Правила редиректов](../docs/API.md#seo-редиректы) ·
  [Переход на OpenAPI v29.1](../docs/OPENAPI_MIGRATION_PLAN.md#v291--seo-redirects).

### TASK-105 — Структурированные данные страниц каталога

- **Дата завершения.** 2026-12-01
- **Результат.** Nuxt SSR выводит Schema.org для индексируемых страниц каталога с собственным
  canonical. Карточка товара содержит Product, BreadcrumbList и Offer с реальной ценой в RUB,
  наличием и единицей продажи. Каталог, категории, бренды и коллекции получают CollectionPage со
  списком товаров первой SSR-выдачи. Прошли 266 сценариев Client E2E в двух прогонах, сборка,
  типизация, форматирование, независимое ревью и HTTP-проверка с локальным Laravel.
  [Структурированные данные](../frontend/client/README.md#catalog-structured-data).

### TASK-106 — Предложения SEO-заголовков и описаний

- **Дата завершения.** 2026-12-01
- **Результат.** Редактор SEO показывает до трёх вариантов заголовка и описания товара,
  категории или бренда от локального OpenAI-совместимого сервера. Выбранную пару можно перенести
  в поля, отредактировать и сохранить отдельно. Прошли 990 backend-тестов на SQLite с 8
  пропусками, 20 профильных тестов на изолированном PostgreSQL 17, 361 Admin unit-тест, 17
  Chromium-сценариев с axe и проверкой пяти ширин, сборка, PHPStan, Pint, ESLint, Prettier,
  проверка совместимости OpenAPI и независимое ревью Backend и UI. HTTP-адаптер проверен на
  синтетических ответах loopback-сервера. Генерация включается после настройки установленной
  локальной модели. [Сценарий редактора](../docs/API.md#ai-черновики-seo) ·
  [Настройка](../docs/ENVIRONMENT.md#локальная-модель-для-seo-черновиков).

## Phase 9 — Analytics

### TASK-110 — Агрегаты заказов на главной Admin

- **Дата завершения.** 2026-12-01
- **Результат.** Главная Admin показывает реальные агрегаты за текущий день, неделю и месяц по
  Москве и количество созданных заказов по дням. Просмотр требует `analytics.view`. Миграция
  индекса прошла применение, откат и повторное применение на PostgreSQL 17 и применена локально.
  Проверены 995 SQLite-тестов с 8 пропусками, 892 PostgreSQL feature-теста, 361 Admin unit-тест,
  целевые Chromium-сценарии на Windows и Linux, независимое UI-ревью, Pint, PHPStan и OpenAPI
  v29.3. В общем Admin E2E прошли 768 из 774 сценариев. Новый снимок дашборда прошёл в отдельном
  сравнении, сценарий фильтров товаров прошёл три повторных запуска, остальные четыре снимка
  побайтно совпали с расхождениями на исходной ревизии. Эталон macOS не обновлялся.
  [Интерфейс](../frontend/admin/src/features/dashboard/components/DashboardWorkspace.vue) ·
  [API](../docs/API.md#дашборд-заказов) ·
  [Переход на OpenAPI v29.3](../docs/OPENAPI_MIGRATION_PLAN.md#v293--order-dashboard).

### TASK-111 — Дневные суммы оплаченных продаж

- **Дата завершения.** 2026-12-01
- **Результат.** Вкладка «Оплаченные продажи» на главной Admin показывает сумму полных оплат,
  число заказов и дневные суммы по фактической дате оплаты с границами периодов по Москве.
  Доступ требует `analytics.view`. В карточке заказа можно указать фактическое время платежа,
  реквизиты редактируются с сохранением даты. Индекс прошёл применение, откат и повторное
  применение на PostgreSQL 17, затем применён локально. Прошли 898 PostgreSQL feature-тестов,
  992 SQLite-теста с 9 пропусками, 361 Admin unit-тест, 26 целевых Chromium-проверок Linux и 4
  Windows, независимое UI-ревью, lint, сборка, Pint, PHPStan и OpenAPI v29.4. Визуальные эталоны
  проверены для Linux и Windows.
  [Интерфейс](../frontend/admin/src/features/dashboard/components/DashboardWorkspace.vue) ·
  [API](../docs/API.md#дашборд-оплаченных-продаж) ·
  [Переход на OpenAPI v29.4](../docs/OPENAPI_MIGRATION_PLAN.md#v294--paid-sales-dashboard).

### TASK-112 — Ежемесячные отчёты о продажах

- **Дата завершения.** 2026-12-01
- **Результат.** Вкладка «Ежемесячные отчёты» на главной Admin показывает итоги и таблицу по
  дням выбранного календарного месяца по Москве. Заказы считаются по дате создания и текущему
  статусу, полные оплаты — по фактической дате оплаты. Доступ требует `analytics.view`. API
  использует существующие индексы. Прошли 903 PostgreSQL feature-теста, 996 SQLite-тестов с 10
  пропусками, 361 Admin unit-тест, по 17 целевых Chromium-проверок на Windows и Linux,
  независимое UI-ревью, сборка, статические проверки и проверка совместимости OpenAPI v29.5.
  Визуальные эталоны главной обновлены для Windows и Linux, macOS остаётся без нового снимка. У
  общего сообщения об ошибке сохраняется согласованное исключение по контрасту.
  [Интерфейс](../frontend/admin/src/features/dashboard/components/MonthlyReportPanel.vue) ·
  [API](../docs/API.md#ежемесячный-отчёт) ·
  [Переход на OpenAPI v29.5](../docs/OPENAPI_MIGRATION_PLAN.md#v295--monthly-analytics-report).

### TASK-113 — Продажи по категориям, брендам и товарам

- **Дата завершения.** 2026-12-02
- **Результат.** Вкладка «Продажи по каталогу» показывает суммы позиций полностью оплаченных
  заказов по категориям, брендам или товарам за выбранный месяц по Москве. Доступ требует
  `analytics.view`. Категория и бренд новых заказов фиксируются при оформлении. Для старых
  заказов используется текущий каталог, о чём сказано в отчёте. Миграция прошла применение,
  откат и повторное применение на изолированном PostgreSQL 17 и применена локально. Прошли 908
  PostgreSQL feature-тестов, 1000 SQLite-тестов с 11 пропусками, 361 Admin unit-тест, по 18
  проверок Chromium на Windows и Linux, независимое UI-ревью, сборка, статические проверки и
  проверка совместимости OpenAPI v29.6. Эталоны главной проверены на Windows и Linux. Проверка
  эталона macOS открыта.
  [Интерфейс](../frontend/admin/src/features/dashboard/components/CatalogSalesPanel.vue) ·
  [API](../docs/API.md#продажи-по-каталогу) ·
  [Переход на OpenAPI v29.6](../docs/OPENAPI_MIGRATION_PLAN.md#v296--catalog-sales-report).

### TASK-114 — Средний чек оплаченных продаж

- **Дата завершения.** 2026-12-02
- **Результат.** На вкладке «Оплаченные продажи» средний чек считается из итогов полных оплат за
  выбранный период по Москве. Сумма делится на число заказов с округлением до копеек. При
  отсутствии оплат отображается прочерк. Admin использует действующий API. Прошли 361 Admin
  unit-тест, 11 сценариев Chromium на Windows, независимое UI-ревью на пяти ширинах, сборка и
  статические проверки. Целевые тесты API на SQLite дали 7 успешных проверок и 2 пропуска для
  PostgreSQL.
  [Интерфейс](../frontend/admin/src/features/dashboard/components/DashboardWorkspace.vue) ·
  [Правило расчёта](../docs/API.md#дашборд-оплаченных-продаж).

### TASK-115 — Выбор месяца в статистике на главной Admin

- **Дата завершения.** 2026-12-14
- **Результат.** В режиме «Месяц» вкладки «Статистика заказов» и «Оплаченные продажи»
  используют общий выбор года и месяца. По умолчанию выбран текущий месяц по Москве,
  карточки и графики за выбранный другой месяц загружаются из ежемесячного отчёта.
  Выбранный месяц сохраняется при переключении между этими вкладками и периодами.
- **Проверки.** Прошли сборка, ESLint, Prettier, 368 Admin unit-тестов, по 13 проверок
  Chromium на Windows и Linux с визуальным эталоном и независимое UI-ревью на пяти ширинах.
  В целевой проверке API на SQLite прошли 16 тестов, 3 сценария для PostgreSQL пропущены.
  Визуальный эталон macOS требует обновления в соответствующем окружении.
  [Интерфейс](../frontend/admin/src/features/dashboard/components/DashboardWorkspace.vue) ·
  [Источник данных](../docs/API.md#ежемесячный-отчёт).

## Phase 10 — Client

### TASK-120 — Самостоятельная страница каталога

- **Дата завершения.** 2026-11-12
- **Результат.** Основной самостоятельный каталог: `/catalog` больше не зависит от CMS-блока или
  публикации контентной страницы. Реализованы дерево категорий с порядком из админки,
  бренд/коллекция, цена, наличие, сортировки, пагинация и восемь типов характеристик только при
  `is_filterable` и явном назначении выбранной категории. URL восстанавливает выбор; desktop
  sidebar, mobile drawer и защищённый preview используют общие компоненты. Обычный CMS-блок
  сохранён. SQLite 847 tests/9342 assertions (8 skips), PostgreSQL 53/3061; Client 84 E2E, Admin
  319 unit и 52 E2E, сборки и статические проверки PASS. Независимый UI Design Guard PASS. Новых
  миграций БД и коммитов нет. Редактируемое представление фильтров остаётся будущим подпунктом
  TODO.
- **Материалы.**

  - [Изменённые файлы, проверки и ограничения](../docs/CATALOG_2026-11-12.md).

### TASK-120 — Горизонтальный ряд категорий над выдачей

- **Дата завершения.** 2026-11-12
- **Результат.** Уточнение внешнего вида: категории возвращены отдельной горизонтальной строкой
  над товарами и закрепляются под фактической высотой шапки при прокрутке. При закреплении
  появляется полноширинная тонкая линия; длинные списки ограничены высотой viewport. Из sidebar
  и мобильного drawer категории убраны, в них остаются товарные фильтры. Порядок из админки,
  URL-фильтры, самостоятельный каталог и preview сохранены. Клавиатурный фокус показывается ниже
  обеих закреплённых областей. Client typecheck/build/format, 35 целевых E2E и независимый UI
  Design Guard PASS. Backend/API не менялись, коммита нет.
  [Файлы и проверки](../docs/superpowers/plans/2026-11-12-catalog-top-categories.md).

### TASK-120 — Дерево категорий на мобильных экранах

- **Дата завершения.** 2026-11-12
- **Результат.** Последующее мобильное уточнение владельца: до 1024 px верхний ряд категорий
  скрыт, категории отображаются вертикальным деревом перед остальными фильтрами в общей боковой
  панели. Выбор закрывает панель и возвращает фокус кнопке; применённые бренд/цена/сортировка
  сохраняются, характеристики и номер страницы очищаются при смене категории как прежде. От 1024
  px сохраняется верхняя закреплённая строка. Typecheck/build/format, 35 целевых E2E (46.6s),
  граница 1023/1024 и независимый UI Design Guard PASS. Backend/API/миграции не менялись,
  коммита нет.
- **Материалы.**

  - [Файлы и проверки](../docs/superpowers/plans/2026-11-12-catalog-top-categories.md).

### TASK-120 — Строки категорий в боковом фильтре

- **Дата завершения.** 2026-11-12
- **Результат.** Оформление категорий в боковом фильтре приведено к основному меню сайта:
  полноширинные строки, тонкие разделители, номера справа, ink-текст 500 и muted при наведении.
  Шрифт категорий 16 px, размер основного меню 26–34 px сохранён. Общие стили вынесены в
  drawer-navigation.css, используются SiteNavigation и вертикальным CatalogCategories. Верхние
  desktop-категории и поведение выбора сохранены. Typecheck/build/format PASS; 44 проверки общей
  навигации и 22 финальных проверки каталога/preview PASS; независимый UI Design Guard PASS по
  парным скриншотам 320/640/768. Коммита нет.
  [Файлы и результаты](../docs/superpowers/plans/2026-11-12-catalog-top-categories.md).

### TASK-120 — Типографика и раскрытие категорий мобильного фильтра

- **Дата завершения.** 2026-11-12
- **Результат.** Мобильный фильтр: текст категорий уменьшен до 13 px, как у строк фильтра.
  «Сантехника» и другие родители раскрывают детей по образцу «Услуг», с общей анимацией,
  aria/inert и Escape. Выбор дочерней категории не закрывает панель и не меняет URL/карточки;
  независимые metadata загружают характеристики только выбранной draft-категории. Apply
  применяет категорию и остальные фильтры вместе, reset в панели очищает только draft. Добавлены
  retry/loading и защита от устаревших ответов; desktop-ссылки сохранены.
  Typecheck/build/format, 25 E2E (28.8s) и независимый UI Design Guard PASS.
  Backend/БД/зависимости не менялись, коммита нет.
- **Материалы.**

  - [Файлы и проверки](../docs/superpowers/plans/2026-11-12-mobile-catalog-draft.md).

### TASK-120 — Алфавитное меню активных брендов

- **Дата завершения.** 2026-11-17
- **Результат.** Добавлено алфавитное меню выбранных активных брендов под категориями каталога.
  Непустые `0–9`, латинские начальные буквы, `РУС`; панель на ширину контейнера, четыре
  desktop-колонки, адаптивность и keyboard/touch. Переключатель в форме бренда, default false,
  публичный список и аудит; локальная additive migration применена без выбора брендов за
  владельца. Независимый UI Design Guard PASS. Backend 846 PASS / 8 SKIP, PostgreSQL 46 PASS и
  отдельный новый набор 6 PASS; Admin 322 unit и 20 E2E PASS; Client 30 catalog E2E,
  typecheck/build/format PASS. Полный отчёт, файлы и ограничения:
  [CATALOG_BRAND_MENU_2026-11-17.md](../docs/CATALOG_BRAND_MENU_2026-11-17.md). Коммита нет.

### TASK-120 — Быстрое включение бренда в алфавитное меню

- **Дата завершения.** 2026-11-17
- **Результат.** Уточнение TASK-120: быстрый переключатель «В алфавитном меню» добавлен прямо в
  строки брендов. PATCH одного поля, без открытия формы и сброса поиска/страницы;
  pending/error/retry и сохранение фокуса. Admin check PASS, 327 unit и 24 brand E2E PASS; пять
  ширин, axe, независимый UI Design Guard PASS. После точечного обновления принятых эталонов
  Windows 13 и Linux 17 проверок PASS; Linux production build PASS. Рабочие бренды не
  изменялись, коммита нет. Файлы и полный результат:
  [отчёт](../docs/CATALOG_BRAND_MENU_2026-11-17.md).

### TASK-120 — Центрирование алфавита брендов

- **Дата завершения.** 2026-11-17
- **Результат.** Уточнение TASK-120: подпись и буквы алфавитного меню собраны компактной группой
  по центру вместо space-between. Полная ширина dropdown сохранена; центрированный перенос на
  узких экранах. Client typecheck, format/build и 7 menu E2E PASS; пять ширин и независимый UI
  Design Guard PASS. Изменены CatalogBrandNavigation.vue, UI-032 и отчёт
  CATALOG_BRAND_MENU_2026-11-17.md. Коммита нет.

### TASK-120 — Каталог отдельного бренда

- **Дата завершения.** 2026-11-17
- **Результат.** Реализован выбранный первый вариант каталога бренда. Алфавит сверху, категории
  бренда со стабильными счётчиками, независимое снятие бренда/категории, понятные «Все товары
  бренда»/«Весь каталог», scoped reset, отмена mobile draft и общий preview. OpenAPI v23.0;
  миграций нет. 44 Client E2E PASS, backend 852 PASS / 8 SKIP, PostgreSQL 43 PASS и финальный
  набор 5 PASS; typecheck/format/build/Pint/PHPStan/architecture/OpenAPI PASS. Независимый UI
  Design Guard выполнен, P2 исправлены RED → GREEN. Composer audit недоступен: Packagist
  timeout. Коммита нет.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/CATALOG_BRAND_SCOPE_2026-11-17.md).

### TASK-120 — Человекочитаемые адреса страниц брендов

- **Дата завершения.** 2026-11-18
- **Результат.** По уточнению владельца прежний референс заменён ЧПУ страницами `/brand/<slug>`.
  Имя, description и contain-изображение бренда показаны в PageIntro; алфавит одинаковый с
  каталогом, категории центрированы, верхний отступ 55 px. Legacy 301, SSR/SEO/sitemap,
  active-only brand choices, null/error/retry и mobile Apply/cancel. Миграций и коммита нет. 75
  Client E2E PASS; backend 859 PASS / 8 SKIP, PostgreSQL 43 PASS;
  typecheck/format/build/Pint/PHPStan/architecture/OpenAPI PASS, UI Guard выполнен. Composer
  audit: прежний low Laravel advisory, зависимости не менялись.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/BRAND_PAGES_2026-11-18.md).

### TASK-120 — Шапка и алфавит брендов на узких экранах

- **Дата завершения.** 2026-11-18
- **Результат.** Уточнения владельца к шапке и TASK-120: бургер центрирован в общем
  UiIconButton; выбранная буква без постоянного подчёркивания; алфавит скрыт до 1024 px
  включительно в каталоге, брендах и preview. Typecheck/format/build, 32 Client E2E и
  независимый UI Design Guard PASS. Реальная Kerama Marazzi проверена при 704 px. Миграций и
  коммита нет.
- **Материалы.**

  - [Файлы, проверки и ограничения](../docs/CLIENT_HEADER_BRAND_MENU_2026-11-18.md).

### TASK-120 — Раздельное поведение фильтра и алфавита брендов

- **Дата завершения.** 2026-11-24
- **Результат.** Боковой фильтр «Бренд» сохраняет `/catalog`, текущую категорию и совместимые
  ограничения. Алфавит открывает профиль `/brand/<slug>`. Клавиатурный фокус на поле «Бренд»
  сохраняется при загрузке. Проверено на локальном каталоге с Kerama Marazzi и независимым UI
  Design Guard. Сборка, typecheck, Prettier и 110 сценариев E2E прошли. Код: `catalog.vue`,
  `catalogLocation.ts`, `useCatalog.ts`, `CatalogPageBody.vue`, `CatalogFilterForm.vue`,
  `CatalogBrandNavigation.vue`. Регрессии: `brand-pages.spec.ts`, `catalog-brand-scope.spec.ts`,
  `product-pages.spec.ts`, `product-collections.spec.ts`. Правило обновлено в
  [UI-033](../docs/CLIENT_UI_KIT.md#страницы-брендов-и-категории--ui-033--уточнено-2026-11-24).

### TASK-120 — Переходы к бренду и коллекции из карточки товара

- **Дата завершения.** 2026-11-24
- **Результат.** «Все товары бренда» в карточке ведёт на профиль бренда, ссылки коллекции — на
  `/collection/<brand>/<slug>`. Общий `CollectionBanner.vue` показывает те же заголовок,
  описание и фото. Ниже `CatalogPageBody.vue` выводит товары, категории и фильтры этой
  коллекции. Клиентские изменения в маршруте `collection/[brand]/[slug].vue`, каталоге,
  `ProductPurchase.vue`, `ProductCollectionStory.vue` и sitemap. API профиля, списка коллекций и
  фильтр `collection_slug` описаны в `API.md` и OpenAPI v24.0. Используется существующая схема
  коллекций. Сборка, typecheck, Prettier, 118 браузерных сценариев и финальные 18 профильных
  сценариев прошли. Backend: 924 теста SQLite прошли, 8 пропущены. PostgreSQL: 17 тестов прошли.
  Pint, PHPStan по изменённым файлам и проверки OpenAPI прошли. Независимое UI-ревью подтвердило
  совпадение баннеров, 4 товара в локальной «Аллее», доступность и работу на пяти ширинах.
  Правило — [UI-043](../docs/CLIENT_UI_KIT.md#страница-коллекции--ui-043--2026-11-24).

### TASK-120 — Общая компоновка баннеров бренда и коллекции

- **Дата завершения.** 2026-11-24
- **Результат.** Шапка бренда оформлена по образцу страницы коллекции. `SplitBanner.vue` задаёт
  общие фон, сетку, отступы и типографику для `BrandBanner.vue` и `CollectionBanner.vue`.
  Логотип вписывается целиком. Подключение выполнено в `CatalogPageBody.vue` и
  `pages/brand/[slug].vue`, прежний вариант бренда удалён из `PageIntro.vue`. При нехватке места
  снизу алфавитное меню открывается вверх (`useBrandAlphabetMenu.ts`). Проверки обновлены в
  `brand-pages.spec.ts`, `catalog-brand-menu.spec.ts` и `product-collections.spec.ts`.
  Независимое UI-ревью сравнило реальные баннеры Kerama Marazzi и «Аллеи» на восьми ширинах и
  проверило меню при высотах 720 и 900 px. Build, typecheck, Prettier и 58 профильных E2E прошли
  на итоговой сборке. API и миграции не затронуты. Правила —
  [UI-032 и UI-033](../docs/CLIENT_UI_KIT.md#алфавитное-меню-брендов--ui-032--уточнено-2026-11-18).

### TASK-120 — Ограничение количества видимых вариантов фильтра

- **Дата завершения.** 2026-12-02
- **Результат.** В разделе «Контент → Общее оформление → Вид фильтров» настраивается число
  видимых вариантов каждой характеристики до «Показать ещё». Пустое поле показывает все
  варианты. Отмеченные значения остаются видимыми после сворачивания, включая восстановленные из
  URL. Сохранённый черновик используется в защищённом предпросмотре каталога. Публикация
  применяет лимит на витрине, в том числе в мобильной панели.
- **Проверки.** Прошли 1002 теста SQLite при 11 пропусках, 23 проверки на изолированной
  PostgreSQL, 361 Admin unit-тест, 29 браузерных тестов Admin и 63 Client E2E. Прошли сборки,
  typecheck Client, Prettier, ESLint с исключением локальных артефактов `.tmp`, Pint, PHPStan,
  проверка архитектуры и OpenAPI v30.0. UI Design Guard проверил оба интерфейса на пяти ширинах
  и подтвердил сохранение фокуса при снятии отметки с варианта. Контраст текста ошибки
  существующего `UiField` составляет 3,76:1 при требуемых 4,5:1. Composer audit сообщил о шести
  advisories в действующих зависимостях. ·
  [Витрина](../docs/CLIENT_UI_KIT.md#число-видимых-вариантов-характеристики) ·
  [OpenAPI v30.0](../docs/OPENAPI_MIGRATION_PLAN.md#v300--catalog-filter-display-limit).
- **Изменённые файлы.**

  - **Backend.** `backend/app/Http/Requests/Api/V1/Admin/UpdateSiteAppearanceRequest.php`,
    `backend/app/Queries/ContentPreviewQuery.php`,
    `backend/app/Queries/SiteAppearanceQuery.php`,
    `backend/app/Services/HomePageManagementService.php`,
    `backend/tests/Feature/Api/SiteAppearanceManagementTest.php`.
  - **Admin.** В `frontend/admin/src/features/appearance/` изменены
    `components/AppearanceWorkspace.vue`, `components/SiteChromeEditor.vue`,
    `composables/useAppearance.ts`, `services/appearance.ts`, `types/appearance.types.ts`.
    Проверки в `frontend/admin/e2e/appearance.spec.ts`,
    `frontend/admin/tests/appearanceCopyright.test.ts`,
    `frontend/admin/tests/footerLinks.test.ts` и
    `frontend/admin/tests/navigationAppearance.test.ts`.
  - **Client.** В `frontend/client/app/` изменены
    `features/catalog/components/CatalogAttributeFilter.vue`,
    `features/catalog/components/CatalogFilterForm.vue`,
    `features/catalog/components/CatalogPageBody.vue`, `pages/preview/[slug].vue`,
    `services/siteAppearance.ts`, `types/siteAppearance.ts`. Проверки в
    `frontend/client/e2e/catalog-filter-controls.spec.ts`, `frontend/client/e2e/mock-api.mjs` и
    `frontend/client/e2e/preview.spec.ts`.
  - **Документация.** `docs/API.md`, `docs/CONTENT_WORKSPACE_UX.md`, `docs/CLIENT_UI_KIT.md`,
    `docs/OPENAPI_MIGRATION_PLAN.md`, `docs/openapi.json`, `tasks/TODO.md`, `tasks/DONE.md`.

- **Материалы.**

  - [Панель Admin](../docs/CONTENT_WORKSPACE_UX.md#общее-оформление-и-магазины-task-c004)

### TASK-121 — Публичные страницы категорий

- **Дата завершения.** 2026-11-30
- **Результат.** Активные категории открываются на `/category/{slug}` с товарами дочерних
  категорий, управляемыми SEO-метаданными и общими фильтрами каталога. Хлебные крошки товара
  ведут на ЧПУ категории. Старые адреса с фильтром сохраняют `noindex,follow`. Прошли 954
  SQLite-теста с 8 пропусками, 859 PostgreSQL feature-тестов, 7 Admin SEO E2E и независимый UI
  Design Guard на ширинах 320–1280 px. OpenAPI v28.0, Pint, PHPStan и проверка архитектуры
  прошли. У заглушки товара без фото сохраняется известный контраст 4,25:1 при требуемых 4,5:1.
  [Страница категории](../docs/CLIENT_UI_KIT.md#страница-категории) ·
  [Переход на OpenAPI v28.0](../docs/OPENAPI_MIGRATION_PLAN.md#v280--public-category-pages).

### TASK-122/123 — Карточки товаров Nuxt и гостевая корзина

- **Дата завершения.** 2026-10-29
- **Результат.** Дизайн HTML-образца перенесён в реальные Nuxt-карточки `/products/{slug}` и
  серверную гостевую корзину. Динамические фото, варианты, связанные товары, бренд/коллекция,
  короткие крошки, центрированные вкладки без линии, SSR/SEO и sitemap. Количество всегда целое
  по решению владельца; checkout остаётся отдельно. Демонстрация, её файлы и серверы удалены;
  исходные референсы сохранены. Client 96 E2E PASS, после UI-fix 15 focused PASS, backend 675
  PASS/1 skipped, независимый UI Design Guard принят.
- **Материалы.**

  - [Реализация, файлы и проверки](../docs/CLIENT_PRODUCT_PAGES_REPORT_2026-10-29.md).

### TASK-124 — Согласие на обработку ПДн в заказе

- **Дата завершения.** 2026-11-03
- **Результат.** На шаге подтверждения заказа добавлен обязательный чекбокс согласия на
  обработку ПДн и доступ к опубликованным текстам согласия и политики. Витрина блокирует
  подтверждение без отметки и при недоступности документов. Публикация документов остаётся
  частью TASK-145.

### TASK-124 — Подпись согласия на обработку ПДн

- **Дата завершения.** 2026-11-05
- **Результат.** Подпись обязательного чекбокса оформления заменена на «Я даю согласие на
  обработку персональных данных, в соответствии с политикой конфиденциальности». Ссылки
  открывают `/personal-data/` и `/privacy-policy/` в новых вкладках без потери формы и без
  отметки чекбокса. Общие страницы документов показывают опубликованные версии существующего API
  при SSR; ошибка и повтор используют PageState. Тексты публикуются через настройки Admin, API и
  миграции не менялись. Проверены сборка, типизация, форматирование, 17 тестов
  корзины/оформления/документов и пять ширин. Независимый UI Design Guard не выявил блокирующих
  замечаний.

### TASK-124 и TASK-125 — Переход из боковой корзины к оформлению

- **Дата завершения.** 2026-11-03
- **Результат.** Боковая корзина ведёт на `/cart`, затем на `/checkout`. Во время отправки
  нельзя перейти на другой маршрут витрины. После ответа API покупатель видит номер и состав
  заказа. При обрыве ответа ручной повтор использует исходный Idempotency-Key. Проверены возврат
  в каталог, порядок Tab, сохранение фокуса при изменении ширины и сводка на 320 px. Повторное
  независимое UI Design Guard ревью подтвердило исправления.

### TASK-124 и TASK-125 — Повторная проверка корзины и оформления

- **Дата завершения.** 2026-11-05
- **Результат.** Повторная проверка TASK-124 и TASK-125. Сборка, типизация, форматирование и 14
  браузерных тестов корзины и оформления прошли. Проверка мобильного overflow в
  `checkout.spec.ts` сравнивает ширину контента с доступной шириной документа и учитывает полосу
  прокрутки Windows.

### TASK-126 — Индексация базового каталога и публичных страниц

- **Дата завершения.** 2026-12-02
- **Результат.** `/sitemap.xml` включает базовый `/catalog` даже без опубликованной
  CMS-страницы. Опубликованная настройка `is_indexable: false` исключает каталог из sitemap.
  Главная, CMS-страницы и юридические документы выводят `canonical` и `og:url` при успешной
  загрузке. Ответы 404 и 503 сохраняют `noindex` и исключают эти адресные теги.
- **Проверки.** Прошли сборка Nuxt, типизация, Prettier, 273 Client E2E и независимое ревью.
  Проверка production-сборки Nuxt с локальным Laravel подтвердила robots.txt, sitemap с 35
  уникальными адресами, SSR каталога, `noindex` при сортировке, редирект `/home` и
  SEO-метаданные ответа 404.
- **Материалы.**

  - [Контракт витрины](../frontend/client/README.md).

### TASK-127 — Структурированные данные главной и контентных страниц

- **Дата завершения.** 2026-12-02
- **Результат.** Индексируемая главная публикует в SSR `WebSite` и `Organization` с логотипом из
  общего оформления при наличии корректного URL. Информационные CMS-страницы публикуют
  `AboutPage`, `ContactPage` или `WebPage`. Главная, CMS и каталог используют общие правила
  успешной загрузки, собственного canonical, robots и безопасной сериализации JSON-LD.
- **Проверки.** Прошли сборка Nuxt, типизация, Prettier, 19 целевых Client E2E, независимое
  ревью и HTTP-проверка SSR с локальным Laravel. В полном прогоне прошли 275 из 276 сценариев.
  Проверка цвета кнопки корзины при наведении прошла в трёх отдельных повторах после одного сбоя
  в полном прогоне.
- **Изменённые файлы.**

  - **Client.** `app/pages/index.vue`, `app/pages/products/[slug].vue`,
    `app/features/content/components/ContentPageView.vue`,
    `app/features/catalog/components/CatalogPageBody.vue`,
    `app/features/product/utils/productStructuredData.ts`. Общий helper перенесён из
    `app/utils/catalogStructuredData.ts` в `app/utils/structuredData.ts`.
  - **Проверки.** `frontend/client/e2e/page-indexing.spec.ts`,
    `frontend/client/e2e/mock-api.mjs`.
  - **Документация и статус.** `frontend/client/README.md`, `docs/REQUIREMENTS.md`,
    `docs/CURRENT_STATE.md`, `tasks/TODO.md`, `tasks/DONE.md`.

- **Материалы.**

  - [Контракт витрины](../frontend/client/README.md#storefront-structured-data).

### TASK-128 — Ускорение SSR и загрузки изображений витрины

- **Дата завершения.** 2026-12-02
- **Результат.** SSR начинает запросы оформления и реквизитов параллельно. Шапка и контент
  используют один результат в пределах рендера. На странице «Контакты» магазины начинают
  загружаться в ожидании реквизитов. Первый слайд верхнего блока имеет высокий приоритет,
  слайдеры ниже загружают фото лениво. Для штатного фото добавлены WebP шириной 768 и 1024 px.

  В пяти локальных прогонах Chromium на 390×844, DPR 2, с пустым браузерным кэшем, задержкой
  сети 100 мс, загрузкой 1,6 Мбит/с и замедлением CPU вдвое файл первого экрана сократился со
  103 146 до 62 212 байт. Медиана LCP главной снизилась с 3,91 до 3,36 с. Пять прогретых
  SSR-замеров с задержкой тестового API 120 мс дали на «Контактах» 706 → 561 мс и два → один
  запрос реквизитов.

- **Проверки.** Прошли сборка Nuxt, типизация, Prettier, 7 Node-тестов, 5 новых E2E и
  независимый UI Design Guard на пяти ширинах. Production-сборка проверена с локальным Laravel
  на главной, в каталоге, контактах и сотрудничестве. Из 281 E2E-сценария 279 прошли в полном
  прогоне. Проверка мобильных фильтров прошла в трёх отдельных повторах после
  `ERR_NO_BUFFER_SPACE`. Известная нестабильная проверка цвета корзины при наведении прошла в
  двух из трёх повторов.
- **Изменённые файлы.**

  - **SSR.** `app/composables/useSellerContacts.ts`, `app/layouts/default.vue`,
    `StorefrontHeader.vue`, `StoreContacts.vue`, `PartnerContact.vue`.
  - **Изображения.** `PageBlocks.vue`, `HomeHero.vue`,
    `public/images/home/hero-porcelain-{768,1024}.webp`.
  - **Проверки.** `e2e/ssr-performance.spec.ts`, `e2e/image-performance.spec.ts`,
    `e2e/mock-api.mjs`.
  - **Документация и статус.** `frontend/client/README.md`, `docs/CLIENT_UI_KIT.md`,
    `docs/CURRENT_STATE.md`, `tasks/TODO.md`, `tasks/DONE.md`.

- **Материалы.**

  - [Проверки витрины](../frontend/client/README.md#storefront-performance).

## Поддерживаемость и производительность

### TASK-A066 — Проверка конкурентных изменений товарных групп

- **Дата завершения.** 2026-11-25
- **Приоритет.** P1
- **Результат.** Проверка членства после блокировки товара уже реализована в `d3918a8`. Восемь
  регрессионных сценариев на PostgreSQL 17 покрывают создание и расширение группы одновременно
  со сменой категории или бренда в обоих порядках. Тесты подтверждают ожидание блокировки,
  ошибку валидации по нужному полю и сохранение согласованного состава. При возврате раннего
  чтения членства в изолированной копии все четыре сценария, в которых группа сохраняется
  первой, воспроизвели дефект. На текущем коде прошёл весь набор интеграционных тестов каталога
  (23 теста, 151 проверка). Порядок блокировок описан в
- **Материалы.**

  - [DATABASE.md](../docs/DATABASE.md#product_groups).

### TASK-A067 — Защита карточек заказов и обращений от запоздавших ответов

- **Дата завершения.** 2026-11-25
- **Приоритет.** P1
- **Результат.** Списки заказов и обращений принимают только актуальные ответы. Детали, история
  и комментарии публикуются вместе для текущего выбора. Сохранение привязано к карточке, а
  локальный статус заказа отделён от подтверждённого сервером. Повтор после ошибки сохраняет
  последний полный снимок и новые правки. Сборка, ESLint, Prettier, 337 unit-тестов, 38
  профильных Chromium E2E и независимый UI Design Guard прошли.
- **Материалы.**

  - [Описание, файлы и проверки](../docs/ADMIN_ORDERS_REDESIGN_2026-11-05.md#запоздавшие-ответы-заказов-и-обращений).

### TASK-A068 — Обязательные проверки витрины в CI

- **Дата завершения.** 2026-11-25
- **Приоритет.** P2
- **Результат.** В `Client checks` обязательны Prettier и полный production Playwright после
  SSR-сборки. Chromium работает с изолированным mock API и одним worker. При падении CI
  сохраняет браузерные артефакты на семь дней. В чистом Ubuntu 24.04 с Node 24.19.0 прошли
  установка, audit, форматирование, typecheck, SSR-сборка и 230 E2E, включая content, preview и
  axe. Намеренное падение подтвердило сохранение trace и скриншота. `actionlint` прошёл. Запуск
  новой версии в GitHub Actions ожидает публикации изменений.
- **Материалы.**

  - [Команды и диагностика](../docs/CI.md).

### TASK-A069 — Разделение списка товаров и редактора

- **Дата завершения.** 2026-11-25
- **Приоритет.** P2
- **Результат.** Список товаров и карточка разделены. Форма, характеристики, фото, группы и
  связи получили собственные локальные composables и контракты секций. ESLint, Prettier, сборка,
  337 unit-тестов, 132 профильных Chromium E2E и 12 проверок состояний и адаптивности прошли. UI
  Design Guard подтвердил побайтное совпадение снимков списка до и после рефакторинга.
  [Описание, файлы и проверки](../docs/ADMIN_PRODUCTS_REDESIGN.md#разделение-списка-и-карточки-товара--2026-11-25).

### TASK-A070 — Общий HTTP-транспорт Admin

- **Дата завершения.** 2026-11-25
- **Приоритет.** P2
- **Результат.** Admin использует общий HTTP-транспорт и `ApiError` со статусом, кодом и
  ошибками по полям. Параллельные записи разделяют выполняющийся запрос CSRF. После 419
  следующая отправка запрашивает cookie заново. ESLint, Prettier, сборка и 353 unit-теста
  прошли. В Chromium прошли 738 из 742 сценариев, включая ошибку 422 в строке связи товара и
  успешное повторное сохранение. Четыре расхождения с Windows-эталонами воспроизведены на чистом
  `main` (`e670f4c`). Снимки до и после совпали побайтно. Независимое ревью прошло.
- **Материалы.**

  - [Поведение транспорта и контракт ошибок](../docs/API.md#admin-authentication).

### TASK-A071 — Разделение обработки ZIP-импорта изображений

- **Дата завершения.** 2026-11-25
- **Приоритет.** P2
- **Результат.** ZIP-импорт разделён на разбор архива, проверку и запись файлов, транзакционное
  обновление галереи. Новая попытка пишет изображения по уникальным путям до блокировки товара.
  Галерея, контрольная точка, аудит и постановка заменённых файлов на очистку фиксируются
  вместе. Проверены частичная запись, отказ PostgreSQL на COMMIT, ошибка после фиксации,
  повторная очистка и пересечение заданий. Реальный Redis worker обработал 21 SKU за два задания
  и удалил заменённые файлы и исходный ZIP. На PostgreSQL для галереи из 96 PNG медиана
  обработки сократилась с 1 101 до 726 мс, блокировки товара с 554 до 151 мс, пиковая память с
  149,02 до 35,19 МиБ. Прошли 931 backend-тест на SQLite, 837 feature-тестов и 24 интеграционных
  теста на PostgreSQL, а также Pint, PHPStan и архитектурная проверка. `composer audit --locked`
  выявил существующий CVE-2026-128083 в Laravel 13.31.0.
- **Материалы.**

  - [Порядок работы и методика замера](../docs/QUEUE.md#bulk-product-image-imports).

### TASK-A072 — Загрузка маршрутов Admin по требованию

- **Дата завершения.** 2026-11-25
- **Приоритет.** P2
- **Результат.** 25 экранов, включая UI-kit, загружаются после проверки доступа. Начальный JS с
  предзагрузками уменьшился с 1 217,46 до 171,09 кБ (gzip с 345,09 до 62,81 кБ). Диалог
  восстанавливает целевой адрес при сбое чанка. Три рабочих области импорта сохраняют состояние
  при SPA-переходах. Прошли сборка, ESLint, Prettier, 353 unit-теста и 47 профильных E2E. По
  итогам полного Chromium-прогона и повтора после исправления ожидания меню в тестах импорта
  прошёл 741 из 745 сценариев. Четыре Windows-расхождения с эталонами воспроизведены на
  `63ba9e6`, снимки до и после совпали побайтно. UI Design Guard принял диалог на пяти ширинах.
  [Поведение](../docs/ARCHITECTURE.md#загрузка-маршрутов-admin). Детальные замеры по маршрутам
  доступны в истории: `git show 88bdb83:docs/ARCHITECTURE.md`.

### TASK-A073 — Единый расчёт денежных сумм

- **Дата завершения.** 2026-11-03
- **Результат.** Корзина, оформление заказа и платежи используют общий
  [MoneyCalculator](../backend/app/Services/MoneyCalculator.php) с точной десятичной
  арифметикой. Строки корзины подготавливает сервис, цены в заказе сохраняются как decimal. Итог
  выше диапазона БД возвращает `422` и сохраняет корзину. Проверены суммы с копейками, нулевые и
  предельные значения, полная и частичная оплата, возврат и откат при превышении предела на
  PostgreSQL. OpenAPI v15.2 обратно совместим.

### TASK-A074 — Диапазон остатков товара

- **Дата завершения.** 2026-11-25
- **Приоритет.** P2
- **Результат.** API и XLSX-импорт используют общий максимум `2147483647` для существующего
  PostgreSQL `integer`. На PostgreSQL 17 проверены сохранение `0` и `2147483647`, ответ `422`
  при превышении и ошибки строк импорта. Прошли 840 feature-тестов на PostgreSQL и 934
  backend-теста на SQLite (8 пропущено), проверка миграций, Pint, PHPStan, архитектурная
  проверка и OpenAPI. `composer audit --locked` повторно выявил CVE-2026-128083 в Laravel.
  [API](../docs/API.md), [схема БД](../docs/DATABASE.md#products),
  [OpenAPI v25.0](../docs/OPENAPI_MIGRATION_PLAN.md#v250--product-stock-quantity-range).

### TASK-A075 — Производительность поиска и счётчиков товаров

- **Дата завершения.** 2026-11-25
- **Приоритет.** P2
- **Результат.** Четыре Admin-счётчика рассчитываются одним SQL. Поиск использует PostgreSQL GIN
  `pg_trgm` и существующий индекс коллекций. На 200 000 синтетических товаров медиана SQL для
  списка по редкому имени снизилась с 894,16 до 5,55 мс, для счётчиков без фильтров — с 47,45 до
  22,76 мс. Результаты девяти сценариев совпали, миграция прошла `up/down/up`. Прошли 842
  PostgreSQL feature-теста в стандартном порядке, полный набор SQLite и статические проверки.
  Единственное падение PostgreSQL с seed `48048` воспроизведено на исходной версии при
  совпадении ID в тесте журнала аудита.
- **Материалы.**

  - [Замеры, планы и воспроизведение](../docs/ADMIN_PRODUCT_QUERY_PERFORMANCE_2026-11-25.md).

### TASK-A076 — Проверка форматирования Admin

- **Дата завершения.** 2026-11-25
- **Приоритет.** P3
- **Результат.** Правило `.tmp/` действует с `51a5ca0`. `npm run format:check` проходит в чистой
  копии и с неформатированными JSON- и Markdown-отчётами в `.tmp/`. Без правила команда
  обнаруживает оба отчёта. С правилом обнаруживает намеренные нарушения в `src/main.ts` и
  `tsconfig.json`. В рабочей копии прошёл `npm run check`, включая 353 unit-теста.
  [Область проверки](../docs/CI.md).

### TASK-A077 — Актуализация основной документации

- **Дата завершения.** 2026-11-26
- **Приоритет.** P3
- **Результат.** Архитектура отражает feature-структуру и Seller UI-kit. Состояние витрины,
  Admin и CI сверено с маршрутизацией, кодом и workflow. Датированные отчёты остаются
  источниками результатов прошлых проверок. Прошли repository hygiene, Markdown links и
  `git diff --check`. [Архитектура](../docs/ARCHITECTURE.md),
  [карта источников](../docs/DOCUMENTATION.md).

### TASK-A078 — Общие преобразования контента витрины

- **Дата завершения.** 2026-11-26
- **Приоритет.** P2
- **Результат.** Маппинг блоков и оформления, типы DTO и преобразования URL вынесены из сервиса
  главной. Проверены SSR, SEO, фильтрация ссылок, адреса медиа и отсутствие черновика в SSR
  payload. Прошли typecheck, production build, Prettier, 35 профильных production E2E, 2 dev E2E
  и независимое ревью UI Design Guard. В полном прогоне Playwright отметил успех всех 230
  сценариев, но команда зависла на завершении тестовых серверов.
  [Архитектура Client](../docs/ARCHITECTURE.md#4-client).

### TASK-A079 — Разделение обработки строки Excel-шаблона

- **Дата завершения.** 2026-11-26
- **Приоритет.** P2
- **Результат.** Обработчик строки шаблона категории явно определяет товар по SKU и бренд,
  нормализует поля и варианты характеристик, проверяет обязательные значения и передаёт запись
  существующему executor. Сервис импорта по-прежнему фиксирует результат строки вместе с
  контрольной точкой. Регрессия проверяет, что поздний конфликт имени откатывает товар,
  характеристики, аудит и выделение SKU, а повторный запуск пропускает строку. Прошли 22
  профильных теста на SQLite и PostgreSQL 17, 843 PostgreSQL feature-теста, 937 тестов на SQLite
  при 8 пропусках, а также Pint, PHPStan, архитектурная проверка и `composer validate --strict`.
  `composer audit --locked` показал существующий CVE-2026-128083 в Laravel.
- **Материалы.**

  - [Порядок обработки](../docs/QUEUE.md#product-imports).

### TASK-A080 — Разделение подготовки Excel-шаблонов

- **Дата завершения.** 2026-11-26
- **Приоритет.** P2
- **Результат.** Генератор шаблонов импорта разделяет нормализацию стилей, текстовый формат
  идентификаторов и проверку значений по спискам. Во всех трёх проверенных XLSX после
  рефакторинга изменились только служебные метки времени. Excel открыл файлы в обычном режиме,
  распознал списки в строках 2 и 5001 и сохранил ведущие нули артикула и штрихкода. Прошли 937
  backend-тестов на SQLite при 8 пропусках, 843 feature-теста на PostgreSQL 17, Pint, PHPStan,
  архитектурная проверка и `composer validate --strict`. `composer audit --locked` показал
  существующий CVE-2026-128083 в Laravel.
- **Материалы.**

  - [Формат шаблона](../docs/API.md#товары).

### TASK-A081 — Поэтапная загрузка данных карточки товара

- **Дата завершения.** 2026-11-26
- **Приоритет.** P2
- **Результат.** Карточка товара загружает данные по шагам. Список групп ищет по названию и
  коду, возвращает до 25 кратких записей и загружает детали выбранной группы по ID. Выбор
  сохраняется вне результатов. На 60 синтетических группах прежнее открытие запрашивало 8
  ответов с 765 058 байтами JSON. После изменения открытие обходится данными списка, компактный
  поиск возвращает 2 376 байт. Прошли 353 Admin unit-теста, 142 профильных Chromium E2E,
  проверки PostgreSQL и SQLite, статические проверки и OpenAPI. Независимый UI Design Guard
  принял изменения.
- **Материалы.**

  - [Поведение, замеры и результаты проверок](../docs/ADMIN_PRODUCTS_REDESIGN.md#загрузка-данных-редактора-по-шагам--2026-11-26).

### TASK-A082 — Разделение панелей и состояния импортов XLSX и ZIP

- **Дата завершения.** 2026-11-26
- **Приоритет.** P2
- **Результат.** Импорт XLSX и ZIP использует отдельные панели и компоненты результатов.
  Workspace сохраняет задания при смене вкладки и SPA-маршрута. Ошибка опроса и кнопка повтора
  остаются в активной панели, при повторе возвращается видимый клавиатурный фокус. Прошли 353
  Admin unit-теста, 49 Chromium E2E импорта и навигации, статические проверки и production
  build. Независимый UI Design Guard принял изменения.
- **Материалы.**

  - [Поведение, проверки и изменённые файлы](../docs/ADMIN_PRODUCT_IMPORT_PAGES_REPORT.md#разделение-импорта-xlsx-и-zip--2026-11-26).

### TASK-A083 — Разделение форм реквизитов и юридических документов

- **Дата завершения.** 2026-11-26
- **Приоритет.** P2
- **Результат.** В Admin реквизиты продавца, юридические документы и внутренние согласования
  получили отдельные секции и состояния форм. Workspace загружает данные, координирует общую
  блокировку действий и связывает согласования с опубликованной политикой ПДн. Прошли 354 Admin
  unit-теста, 14 профильных Chromium-проверок, 11 проверок API и OpenAPI, статические проверки и
  сборка. Независимый UI Design Guard принял изменения.
- **Материалы.**

  - [Архитектура, сценарии и результаты проверки](../docs/ADMIN_SETTINGS_WORKSPACE.md).

### TASK-A084 — Общий обход дерева категорий в Admin

- **Дата завершения.** 2026-11-26
- **Приоритет.** P2
- **Результат.** Справочник категорий, редактор товара и импорт XLSX используют общий
  типизированный обход дерева. Каждый сценарий сохраняет свои правила сортировки, доступности и
  подписей. Выбор родителя исключает редактируемую категорию и всех её потомков. Прошли 360
  Admin unit-тестов, 127 профильных Chromium E2E, ESLint, Prettier и production build.
  Независимое ревью завершилось без замечаний.
- **Материалы.**

  - [Реализация и проверки](../docs/ADMIN_CATEGORIES_WORKSPACE_REPORT.md#обход-дерева-категорий-в-admin-task-a084).

### TASK-A085 — Выборка данных для политики хранения ПДн

- **Дата завершения.** 2026-11-26
- **Приоритет.** P2
- **Результат.** Типизированные Query-компоненты выбирают заказы и обращения, а единая проверка
  legal hold используется при подсчёте, выборке и replay. Сервисы сохраняют транзакции, границы
  сроков, пакетные счётчики, tombstones, evidence и блокировку apply до утверждения политики.
  Прошли 943 теста на SQLite при 8 пропусках, 849 feature-тестов и 5 интеграционных тестов
  retention на PostgreSQL 17, миграции, Pint, PHPStan, архитектурная проверка и OpenAPI.
  `composer audit --locked` сообщил о шести advisories в текущих зависимостях Laravel и Symfony.
  Независимое ревью завершилось без замечаний.
- **Материалы.**

  - [Порядок обработки](../docs/OPERATIONS.md#retention-operations).

## Основа проекта

### TASK-001–017 — Базовая инфраструктура и окружение

- **Результат.** Монорепозиторий, Laravel API-only, Vue Admin, Nuxt Client, Docker Compose,
  PostgreSQL, Redis, queue, scheduler, versioned API и OpenAPI.

## Аутентификация и доступ

### TASK-020–029C — Аутентификация, права и журнал аудита

- **Результат.** Admin authentication, password reset, RBAC, policies, audit trail и
  неизменяемость журнала PostgreSQL.

## Каталог

### TASK-030–042Z — Каталог товаров, справочники и поиск

- **Результат.** CRUD каталога, типизированные характеристики, standalone/grouped products, SKU,
  изображения, связи, поиск и защита API.

## Бренды

### Оформление загрузки PDF у бренда

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** общий UiFileDropzone как у фото, красная FileText/PDF-иконка на существующих
  tokens, выбор/drag-and-drop, возврат фокуса при отмене и сохранённые guards.
  Build/lint/format, unit 133/133, полный Windows E2E 549/549 PASS; UI Design Guard accepted.
  [Результат и файлы](../docs/ADMIN_BRANDS_REDESIGN.md#оформление-загрузки-pdf-2026-10-14).

### Загрузка PDF у бренда

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** inline upload в создании/редактировании, до 20 МБ, автоматический выбор
  документа и привязка при сохранении бренда. Permissions, validation, retry/cancel и
  независимые logo/PDF guards сохранены. Build/lint/format, unit 133/133, backend media 3/37
  PASS; полный Windows E2E 547 PASS + устаревшее ожидание ширины поиска, исправлено и повторено:
  25/25 PASS. Адаптивность 320–1280 px, axe и независимый UI Design Guard accepted.
  [Результат и файлы](../docs/ADMIN_BRANDS_REDESIGN.md#загрузка-pdf-в-форме-бренда-2026-10-14).

### Очистка логотипов брендов

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** подключён существующий deleteIfUnused после снятия/замены логотипа и удаления
  бренда. Shared ID/URL, права, rollback и stale model защищены; оригинал/thumbnail удаляются
  durable queue. Native backend 431 PASS + 1 pg-only skip, PostgreSQL feature 351/351, Redis
  integration 1/84 и brand worker smoke 3 сценария/12 deliveries PASS.
  Pint/PHPStan/architecture/Composer validate/OpenAPI PASS; независимое review accepted.
  Composer audit недоступен из-за Packagist timeout (curl 28).
  [Результат, файлы и ограничения](../docs/ADMIN_BRANDS_REDESIGN.md#автоматическая-очистка-логотипа-2026-10-14).

### Поиск рядом с «Добавить бренд»

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** перенесён в PageHeader actions, слева от кнопки, с переносом controls на узком
  экране. Build/lint/format PASS, unit 129/129, Windows E2E 21/21, Linux visual 4/4; независимый
  UI Design Guard accepted.
  [Результат и файлы](../docs/ADMIN_BRANDS_REDESIGN.md#поиск-рядом-с-добавлением-бренда-2026-10-14).

### Поиск брендов

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** по названию/slug во всём справочнике, без учёта регистра, с debounce, очисткой
  и сохранением фильтра при пагинации; empty/error/retry и поздние ответы обработаны.
  API/OpenAPI обновлены, миграции не нужны. Frontend unit 129/129, E2E 30/30, Linux visual 4/4;
  backend SQLite 410 (1 pg-only skip), PostgreSQL feature 329/329. Lint/format/build, backend
  static/API checks PASS; независимый UI Design Guard accepted.
  [Результат, файлы и проверки](../docs/ADMIN_BRANDS_REDESIGN.md#поиск-брендов-2026-10-14).

### Подсветка фокуса в формах категорий и брендов

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** scroll-body оставляет место для полного halo без изменения положения полей и
  утверждённой палитры. Создание/редактирование проверены на 320/640/768/1024/1280 px.
  Lint/format/build PASS, unit 125/125, production E2E 46/46; независимый UI Design Guard
  accepted.
  [Причина, исправление и файлы](../docs/ADMIN_BRANDS_REDESIGN.md#исправление-обрезания-фокуса-2026-10-14).

### Подробный список и формы брендов

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** оформление по образцу категорий, логотип/fallback, страна, статус, описание и
  документы; редактор логотипа, закреплённый footer и портальный выбор страны. Lint/format/build
  PASS, unit 125/125; полный Windows E2E 533 PASS и одна устаревшая табличная проверка,
  заменённая list/keyboard-сценарием; повтор проверок брендов 6/6 PASS. Windows/Linux visual
  regression PASS; независимый UI Design Guard accepted. macOS-эталон требует платформенного
  обновления. [Результат, проверки и файлы](../docs/ADMIN_BRANDS_REDESIGN.md).

## Категории товаров

### Оформление групп в окне характеристик категорий

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** существующий UiCard с серой шапкой и белым телом, компактные строки, отдельные
  название/метаданные, адаптивная обязательность и доступные секции. Lint/format/build PASS,
  unit 125/125, production E2E 37/37; независимый UI Design Guard PASS.
  [Результат и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Окно настройки характеристик категории

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** ширина 896 px, высота viewport с отступами 16 px, список использует доступную
  высоту; шапка и footer закреплены, отмена/сохранение в один ряд. Lint/format/build PASS, unit
  125/125, production E2E 37/37; независимый UI Design Guard PASS.
  [Результат и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### TASK-A086 — Защита деталей категории от запоздавших ответов

- **Дата завершения.** 2026-10-11
- **Результат.** отдельная версия запроса защищает success/error/finally; closeDetails и
  размонтирование инвалидируют старые ответы, включая повторное открытие той же категории.
  Лишние Map/watch незавершённого варианта удалены. Добавлены 11 unit-сценариев и 7 E2E; 15
  адресных unit и 23 существующих category E2E passed. Build/TypeScript, ESLint, scoped Prettier
  и diff check passed. Полный unit: 114 passed, те же 5 failures воспроизведены на HEAD; полный
  format:check сохраняет несвязанные несоответствия, включая `.tmp`. Независимый UI Design Guard
  accepted; API, миграции и палитра сохранены. [Отчёт](../docs/ADMIN_CATEGORIES_OVERVIEW.md).
- **Исходный план и проверки.** TASK-A086 **P1** Защитить детали категории от запоздавших
  ответов

  - Цель:
    [showDetails в useCategoriesWorkspace](../frontend/admin/src/features/categories/composables/useCategoriesWorkspace.ts)
    не подставляет attributes/groups категории A после выбора B. На `9140b92` с управляемыми
    mock-ответами воспроизведены details.id = 2 и attributes/groups.category_id = 1.
  - План: привязать загрузку и применение результата к актуальному selection/request ID;
    применять attributes/groups атомарно, игнорировать устаревшие success/error/finally.
    Закрытие диалога инвалидирует запрос; отказ старого запроса не закрывает актуальные детали.
    Переиспользовать подход TASK-A067, сохранив локальные доменные контракты и API.
  - Готовность: поведенческие regression tests проверяют обратный порядок ответов, ошибку A
    после успеха B, закрытие/повторное открытие и актуальный loading state; category details E2E
    подтверждает соответствие выбранной категории её характеристикам и группам.
  - Выполнено 2026-10-11: 15 адресных unit, 7 новых и 23 существующих category E2E passed;
    независимый UI Design Guard accepted. [Отчёт](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Центрирование пустого фото категории

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** icon/text выровнены по вертикали через сохранение flex layout общего preview.
  Build/lint/scoped format, 6 E2E passed; UI Design Guard accepted.
  [Отчёт и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Локальная ошибка 500 при очистке фото категории

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** причина — неприменённые миграции контента (`home_pages` отсутствовала). После
  резервной копии применены две существующие миграции; проблемный PATCH возвращает HTTP 200,
  проверен с rollback без удаления рабочего фото.
  [Диагностика и проверка](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Очистка файлов фото категории

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** после Save/замены/удаления категории неиспользуемое фото и миниатюра очищаются
  из storage через durable очередь; shared ID/URL references, права и rollback защищены. Backend
  399, PostgreSQL feature 64 + concurrency 5, реальный Redis worker 1/84; static checks/API
  checks passed. Независимое backend review accepted.
  [Отчёт и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Корзина на фото категории

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** подпись убрана, отдельная иконка доступна на hover/focus и touch; снимает связь
  после Save, сам файл сохраняется. 36 E2E + 1 touch, lint/build/scoped format passed; UI Design
  Guard accepted. [Отчёт и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Компактное изображение категории

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** постоянный select заменён checkbox с очисткой и восстановлением, preview 128 px
  и общий dropzone в ряд; фото открывается на весь viewport. Сохранены выбор загруженных файлов,
  права и guards; focus и доступность close проверены. 35 E2E, lint/build/scoped Prettier
  passed; unit 103/108 с 5 прежними failures. UI Design Guard accepted.
  [Отчёт и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Изображение категории из модального окна

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** существующий inline uploader подключён к созданию и редактированию. Автовыбор и
  preview, pending/in-flight guards, ошибки/retry и media.manage сохранены; устранена гонка
  первоначального списка с upload. 33 E2E категорий и 1 appearance regression, lint/build/scoped
  Prettier passed. UI Design Guard accepted.
  [Отчёт и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Единый стиль формы категорий

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** удалён UI документов, окно расширено до 768 px, выровнены поля и отступы,
  действия в одном ряду. Короткий заголовок редактирования сохраняет область полей при имени 255
  символов, меню родителей не обрезается. 23 E2E, lint/build и scoped Prettier passed; unit
  103/108 с 5 прежними failures. UI Design Guard accepted.
  [Отчёт и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Прокрутка создания и редактирования категорий

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** поля прокручиваются в отдельной области, заголовок и кнопки остаются доступны;
  последнее поле больше не перекрывается footer. 23 E2E, включая 10 регрессионных сценариев на
  320–1280 × 600 px, 4 unit, lint/build и форматирование прошли. UI Design Guard accepted.
  [Отчёт и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Выбор категории

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** верхний поиск заменён существующим UiSelect со всеми созданными категориями и
  пунктом «Все категории». Выбор по ID сохраняет контекст дерева, удаление сбрасывает фильтр.
  Открытое меню проверено на 320–1280 px; UI Design Guard accepted, 4 unit и 13 E2E обзора + 5
  baseline на macOS/Linux. [Отчёт](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Обзор категорий

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** выбранный вариант 3 реализован как раскрытая иерархия с родителем и детьми,
  видимостью, группами и характеристиками, отметками обязательности и фильтров. Сохранены формы
  создания и настройки; поиск, retry и ошибки удаления проверены. Один API-запрос обзора,
  прежний контракт tree сохранён. UI Design Guard accepted; backend 374, PostgreSQL 16, E2E 12 +
  baseline 5 на macOS/Linux; пять прежних unit failures воспроизведены на HEAD.
  [Отчёт и файлы](../docs/ADMIN_CATEGORIES_OVERVIEW.md).

### Категории товаров

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** убраны ведущие тире у дочерних категорий в фильтре/форме товара и выборе
  категории для импорта. Lint, build и ручная проверка `/products` прошли; UI Design Guard
  accepted. Общий format check ограничен существующими предупреждениями в `.tmp`; изменённые
  файлы прошли scoped format check.

## Изображения каталога

### TASK-A093 — Иконки шапки и добавления фото на `gray-400`

- **Дата завершения.** 2026-10-04
- **Результат.** Использованы существующие цвета; lint, build, scoped Prettier и
  `git diff --check` прошли. Цвета проверены в `/products`. UI Design Guard accepted.
  [Отчёт](../docs/TASK_A093_REPORT.md).

### Информационный footer фото-модалки, возврат

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** восстановлен блок `UiAlert` «Загрузка, удаление и порядок фото сохраняются
  сразу.» рядом с кнопкой «Готово». UI Design Guard accepted; lint, форматирование, build и 8
  профильных E2E passed. [Файлы и проверки](../docs/ADMIN_PRODUCT_PHOTO_MODAL_REPORT.md).

### Фото товаров, вид галереи

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** убран информационный footer, фото-карточки упрощены до изображения и бейджа
  обложки; удаление вынесено в верхний правый угол фото, порядок меняется перетаскиванием или
  клавишами со сфокусированной карточки, на touch — удержанием и перетаскиванием. UI Design
  Guard accepted. Lint/source format/build, 89 unit и 8 целевых E2E passed.
  [Файлы и проверки](../docs/ADMIN_PRODUCT_PHOTO_MODAL_REPORT.md).

### Общие пустые состояния Admin и фото-модалка

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** `UiEmptyState` получил голубую поверхность для всех коллекций без border;
  фото-модалка фокусирует заголовок во время загрузки, tooltip крестика не всплывает при
  открытии. Кнопка внутри использует оттенок голубого темнее фона. Пунктирный вариант убран; UI
  Design Guard accepted. После последнего уточнения lint, точечный format, build, 89 unit и 15
  фото/tooltip E2E passed; feature E2E проверяет отсутствие border. Предыдущий полный E2E: 280
  passed, 14 failures в старых screenshots/scrollHeader; scrollHeader отдельно passed 2/2.
  Полный прогон после последнего уточнения не запускался. Детали — в
  [отчёте](../docs/ADMIN_PRODUCT_PHOTO_MODAL_REPORT.md).

### Отображение загруженных фото

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** восстановлена отсутствующая ссылка Laravel public/storage, её создание
  добавлено в Compose startup. Оба реальных PNG доступны по HTTP 200 и отображаются в Admin;
  после пересоздания backend проверка повторена. Compose config/diff-check passed.
  [Причина, файлы и проверки](../docs/ADMIN_PRODUCT_PHOTO_MODAL_REPORT.md).

### Фото товаров, уточнение

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** область выбора/перетаскивания в стиле Ozon Seller с иконкой файла и
  параметрами; галерея 4/2/1 по ширине экрана. UI Design Guard accepted; lint/source
  format/build, 89 unit, 58 профильных E2E passed.
  [Файлы и проверки](../docs/ADMIN_PRODUCT_PHOTO_MODAL_REPORT.md).

### Фото товаров из таблицы Admin

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** плюс для отсутствующего фото, карандаш при hover/focus существующей миниатюры и
  отдельное модальное окно загрузки, удаления и изменения порядка. Обложка обновляется в
  таблице; UI Design Guard accepted. Lint/source format/build, 89 unit и 57 профильных E2E
  passed. [Файлы, проверки и ограничения](../docs/ADMIN_PRODUCT_PHOTO_MODAL_REPORT.md).

## Импорт и экспорт

### Ранняя проверка категории Excel-шаблона

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** скрытый ID сравнивается с выбранной категорией до сохранения файла и постановки
  импорта в очередь. HTTP 422 указывает название и ID обеих категорий; переименование файла не
  влияет на проверку. Совместимы create/edit и существующие V1-шаблоны; временный кеш очищается
  при повреждённом XLSX. Backend: 362 tests; PostgreSQL import: 40 tests; Pint, PHPStan,
  architecture, Composer validate/audit и независимый code review passed.
  [Отчёт](../docs/PRODUCT_IMPORT_CATEGORY_PREFLIGHT.md).

### Выпадающая категория импорта товаров

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** меню `UiSelect` вынесено через существующий `teleport-menu` за пределы
  обрезающей `UiCard`. Проверены позиционирование в `body`, закрытие Escape и responsive E2E на
  320–1280 px; цвета и утверждённые стили сохранены.
  [Отчёт](../docs/ADMIN_PRODUCT_IMPORT_SURFACE_REPORT.md).
- **Исходный план и проверки.** Выпадающая категория импорта товаров, 2026-10-06: включён общий
  режим `UiSelect.teleport-menu`, чтобы меню не обрезалось родительской секционной карточкой;
  зафиксировано регрессионным responsive E2E.

### TASK-050–058 — Базовые потоки импорта и экспорта

- **Результат.** XLSX/ZIP import/export, preflight, error reports, resumable queue processing,
  цены, статусы и групповые файлы.

### TASK-A052 — Архитектура обработчиков Excel-импорта

- **Результат.** Workbook I/O, parsing/validation, planning, mutation, template/error reports и
  cleanup разделены по ответственностям без изменения API, checkpoint/resume, transaction и
  locking contracts.
- **Исходный план и проверки.** TASK-A052 Декомпозировать импортный контур backend по
  ответственностям

  - Разделить чтение workbook, parsing, validation, планирование изменений, применение,
    формирование template/error report и cleanup на небольшие компоненты с явными контрактами.
  - Сохранить текущий API, checkpoint/resume, transaction и locking contract; не вводить
    repository/interface без реальной границы persistence или вариативности.
  - Удалить неиспользуемые зависимости и покрыть каждый извлечённый workflow тестами; основные
    orchestration-классы должны пройти review по эвристикам из `backend/AGENTS.md`.
  - Реализовано 2026-09-16: общий product import разделён на workbook reader, value parser, row
    mapper, plan builder и executor; category templates — на schema/reader/writer/OOXML
    validation; group и price/status imports — на reader/planner, template, report и
    orchestration. Публичный API, транзакции, блокировки, durable items, checkpoint/resume и
    cleanup сохранены.

### Прогресс обработки объединений

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** счётчик учитывает все строки групп, включая «Не изменять», вместо единственного
  задания на весь файл. Завершённая обработка показывает 100%; проверены несколько действий,
  неизменяемые строки, ошибки и повторный job. Группа `1234567` уже создана с четырьмя SKU;
  повторная загрузка не требуется. [Отчёт и файлы](../docs/PRODUCT_GROUP_IMPORT_PROGRESS.md).

### Загрузка объединений после сохранения шаблона в Excel

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** пустой заголовок над скрытым справочником больше не вызывает ложную ошибку
  изменения заголовков. Исходная группа `1234567` с четырьмя SKU проверена на текущем PostgreSQL
  с rollback; рабочая группа не создавалась. Backend: 372 tests; PostgreSQL import: 7 tests;
  независимое code review. [Отчёт и файлы](../docs/PRODUCT_GROUP_IMPORT_EXCEL_HEADERS.md).

### Прогресс передачи XLSX

- **Дата завершения.** 2026-10-07
- **Тип.** Доработка
- **Результат.** обе страницы импорта показывают неопределённую полосу во время отправки и
  серверный процент обработки после ответа API. Общий `UiProgressBar` сохраняет стиль и
  reduced-motion, его доступное имя меняется между загрузкой и обработкой. UI Design Guard
  принят; lint, build, scoped format и ручной просмотр трёх маршрутов прошли. Автоматические
  тесты не запускались.

### Секционные панели шагов массового импорта

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** шаги 1–3 во вкладке «Загрузка товаров» оформлены через `UiCard`; поля,
  состояния и загрузчики сохранены. На desktop шаги 2 и 3 стоят рядом и одинаковой высоты, на
  узких экранах идут столбцом. Пояснение про шаблон выделено дополнительным информационным
  `UiAlert` с утверждённой палитрой `blue-light-50` / `blue-light-500`. Axe отмечает контраст
  2.58:1; цвет не менялся без указания владельца. Полный unit: 95 passed, 4 прежних несвязанных
  failure. [Отчёт](../docs/ADMIN_PRODUCT_IMPORT_SURFACE_REPORT.md).
- **Исходный план и проверки.** Секционные панели шагов массового импорта, 2026-10-06: три шага
  во вкладке «Загрузка товаров» используют `UiCard`, без изменения действий и вкладки
  изображений. Шаги 2 и 3 одной высоты в две колонки на desktop, в одну колонку на узких
  экранах; пояснение оформлено дополнительным alert в утверждённой палитре `blue-light-50` /
  `blue-light-500`. Axe фиксирует контраст 2.58:1, самовольной замены цвета нет.
  [Отчёт](../docs/ADMIN_PRODUCT_IMPORT_SURFACE_REPORT.md).

### Область загрузки Excel

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** шаг 3 массового импорта оформлен по образцу фото с выбором/перетаскиванием,
  зелёной XLSX-иконкой, именем и размером файла. Общий `UiFileDropzone` используется для
  Excel/фото и показан в UI-kit. UI Design Guard accepted; lint/build/format прошли, новые unit
  3/3 и Excel E2E прошли. Профильный E2E 21/25, полный 176/304; ограничения проверок описаны в
  [отчёте](../docs/ADMIN_EXCEL_UPLOAD_SURFACE_REPORT.md).

### Ссылка в заголовке импорта

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** по указанию владельца удалена «К списку товаров» с `/products/import`. Переход
  через меню сохраняет фоновую обработку. Lint/format/build и два профильных E2E passed; unit
  98/102 с четырьмя прежними failure. [Отчёт](../docs/ADMIN_PRODUCT_IMPORT_SURFACE_REPORT.md).

### Два шага ZIP-загрузки изображений

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** инструкции и загрузка оформлены отдельными `UiCard`, dropzone совпадает с
  Excel, ZIP-иконка жёлтая, инструкции перенесены в голубой `UiAlert tone="additional"`. Unit
  4/4, build/lint/ format и два профильных responsive E2E passed. Известный контраст alert
  2.58:1 сохранён по указанию владельца; контраст текста требует отдельного указания.
  [Отчёт](../docs/ADMIN_PRODUCT_IMPORT_SURFACE_REPORT.md).

### Статус и шкала импорта XLSX/ZIP

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** постоянный заголовок, шкала 0–100%, процент по серверным счётчикам, activity
  при неизвестном объёме и reduced-motion. Сохранены ошибки и результаты; API не менялся.
  Lint/build/format passed, новые lifecycle E2E 2/2 и scoped axe passed, UI Design Guard
  accepted. Прежние ошибки общего прогона описаны в
  [отчёте](../docs/ADMIN_PRODUCT_IMPORT_SURFACE_REPORT.md).

### Ссылки возврата на страницах импорта

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** ссылка «К списку товаров» удалена со страниц «Цены и статусы» и «Объединить
  товары». Lint/build/scoped Prettier прошли; E2E проверил обе страницы и сохранение импорта при
  навигации. UI Design Guard accepted; Axe для страницы цен сохраняет ранее зафиксированные
  palette contrast findings.

### Доработка «Объединить товары»

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** описание шаблона выделено голубым `UiAlert`; ограничение XLSX перенесено в тело
  шага, а кнопка выбора заменена общим `UiFileDropzone` с XLSX-иконкой, перетаскиванием и
  именем/ размером выбранного файла. UI Design Guard принял компоновку; отметил контраст
  утверждённого `UiAlert` (2.58:1), палитра оставлена без изменений. Lint, scoped Prettier и
  build прошли; браузерная страница визуально проверена. Тесты в этой итерации не запускались.

### Служебные файлы macOS в ZIP-импорте

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** `__MACOSX/`, `.DS_Store` и `._*` пропускаются после проверок безопасности и
  лимитов. Исходный архив пользователя принят инспектором; image import/API tests 14/14, Pint,
  PHPStan, Composer validate/audit и architecture guard прошли.
  [Отчёт](../docs/PRODUCT_IMAGE_IMPORT_MACOS_REPORT.md).

### Белая рабочая область и вкладки массового импорта

- **Дата завершения.** 2026-10-05
- **Тип.** Доработка
- **Результат.** внешняя серая `UiCard` удалена; переиспользуемый `UiSegmentedTabs` с синей
  обводкой 1 px, общей серой рамкой и hover без смены цвета текста добавлен в UI-kit. Витрина
  показывает 4 вкладки и 4 панели. UI Design Guard accepted. Lint, build, форматирование,
  responsive E2E 320–1280 и профильный E2E 1/1 passed. Unit 94/98; оставшиеся 4 ошибки
  существовали в несвязанных тестах. UI-kit E2E дошёл до старого ожидания несуществующей кнопки
  «Прозрачная недоступна». Полный import E2E 16/17 с несвязанным contrast-сбоем на странице цен.
  [Отчёт](../docs/ADMIN_PRODUCT_IMPORT_SURFACE_REPORT.md).
- **Исходный план и проверки.** Белая рабочая область и вкладки массового импорта, 2026-10-05:
  внешняя `UiCard` удалена; новый общий `UiSegmentedTabs` выделен в компонент и представлен в
  UI-kit с четырьмя вкладками и панелями, синей обводкой 1 px поверх общего контура. UI Design
  Guard accepted; lint/build/format и responsive E2E на 320–1280 px passed. Unit 94/98 с 4
  несвязанными прежними ошибками; UI-kit E2E встретил старое ожидание отсутствующей кнопки,
  полный `productImport.spec.ts` 16/17 с несвязанным contrast-сбоем.
  [Отчёт](../docs/ADMIN_PRODUCT_IMPORT_SURFACE_REPORT.md).

## Корзина, заказы и обращения

### TASK-060–084 — Гостевая корзина, оформление заказов и обращения

- **Результат.** Гостевая корзина, защищённый checkout, заказы, email-подтверждение и
  публичные/административные обращения.

## Цены

### Доработка «Цены и статусы»

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** описание шаблона оформлено информационным `UiAlert`, подсказка XLSX перенесена
  в тело шага, выбор файла использует общий `UiFileDropzone` с отображением имени/размера и
  drag/drop. UI Design Guard accepted; lint/build, scoped Prettier и targeted unit passed.
  Responsive и upload assertions прошли; Axe выявил утверждённые цвета `blue-light-500/50`
  (2.58:1) и `success-500/50` (2.48:1), оставлены без изменения по правилу владельца. Полный
  unit: 100 passed, 4 существующих failures в AuthCard, UiBadge, UI-kit tokens и ConfirmDialog.
  Повторная проверка открытой dev-вкладки: после сбоя Vite HMR новые компоненты оставались
  undefined. Полная перезагрузка восстановила информационный текст и XLSX-dropzone; новых
  Vue/Vite ошибок нет.

### Единый формат цен

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** все существующие суммы и денежные поля Admin/Client показывают разделители
  тысяч. Цена, старая цена и сумма оплаты группируются во время ввода; API сохраняет точную
  decimal string без пробелов. Проверено в запускаемой Docker копии и localhost:5173; 85 unit и
  функциональные E2E passed, независимый UI Design Guard принял правку. Ограничения полного
  baseline — [Файлы и проверки](../docs/PRICE_FORMAT_REPORT.md).

### Центрирование меню и мобильный бургер

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** перенесённое desktop меню центрируется между брендом и действиями; mobile
  всегда однострочный, бургер рядом с уведомлениями/профилем использует общий стиль иконок.
  Build/lint/ source format, 73 unit passed; полный macOS E2E 268/273 с пятью прежними product
  baseline mismatch. UI Design Guard accepted, live и production проверены.
  [Результат и проверки](../docs/ADMIN_SCROLL_HEADER_REPORT.md).

## Промежуточный аудит этапов 0–6

### TASK-A001–A006 — Документация и исходный аудит

- **Результат.** Зафиксированы состояние и границы Phases 0–6, канонические документы и task
  ledger; удалены воспроизводимые audit-артефакты.

### TASK-A007–A022 — Архитектура и приёмка этапов 0–6

- **Результат.** Усилены backend/API/data/security/queue/OpenAPI/CI границы, реализованы Admin
  orders/contacts и пройдена итоговая регрессия. Историческое evidence:
  [`INTERIM_AUDIT_FINAL.md`](../docs/INTERIM_AUDIT_FINAL.md).

### TASK-A001 — Зафиксировать исходное состояние и карту реализации Phases 0–6

- **Исходный план и проверки.** TASK-A001 Зафиксировать исходное состояние и карту реализации
  Phases 0–6

  - Сопоставить каждую завершённую задачу с кодом, миграциями, маршрутами, permissions, тестами,
    OpenAPI и экраном Admin/будущего Client; не считать отметку `[x]` доказательством приёмки.
  - Зафиксировать версии зависимостей, состояние БД/очередей/storage и результаты полного набора
    проверок, не изменяя рабочие данные.
  - Составить единый реестр подтверждённых функций, дефектов, технического долга и намеренно
    отложенных возможностей с владельцем в Phase 7–11.

- **Исторический контекст.** Этап «Interim Audit Phases 0–6». Блок завершён; по результатам
  `TASK-A020`–`TASK-A022` переход к следующему prerequisite был разрешён. Refactoring не меняет
  подтверждённый API behaviour без migration plan и синхронного обновления OpenAPI.

### TASK-A002 — Провести повторную приёмку Phases 0–6

- **Исходный план и проверки.** TASK-A002 Провести повторную приёмку Phases 0–6

  - Проверить foundation, auth/RBAC/audit, Catalog, import/export, cart/orders и contacts по
    требованиям, реальному коду и сквозным сценариям.
  - Для каждого расхождения создать адресный follow-up в этом блоке или вернуть исходную задачу
    в работу; не исправлять несвязанные дефекты внутри аудита.
  - Результат аудита хранить как один компактный актуальный отчёт вместо набора повторяющихся
    отчётов по датам.

### TASK-A003 — Утвердить информационную архитектуру и единый стиль документации

- **Исходный план и проверки.** TASK-A003 Утвердить информационную архитектуру и единый стиль
  документации

  - Сделать русский основным языком проектной документации; имена API, кода, технологий и
    общепринятые технические термины оставлять без искусственного перевода.
  - Назначить один канонический документ для каждой темы: обзор, требования, архитектура,
    данные, API/OpenAPI, окружение/эксплуатация, решения и roadmap; остальные документы только
    ссылаются на него и не копируют содержание.
  - Зафиксировать шаблоны для задач, ADR, эксплуатационных инструкций и результатов аудита.

### TASK-A004 — Переписать документацию текущего состояния и roadmap

- **Исходный план и проверки.** TASK-A004 Переписать документацию текущего состояния и roadmap

  - Кратко и однозначно описать фактически реализованное в Phases 0–6, принятые архитектурные
    решения, ограничения и эксплуатационные требования.
  - Отдельно перечислить ещё не реализованные возможности Phases 7–11 и все ранее заложенные
    зависимости: Media, SEO, Analytics, Client и Production.
  - Удалить устаревшие формулировки, смешение времён и языков, дублирование и журнальные
    подробности, не нужные для следующей задачи; проверить все внутренние ссылки.

### TASK-A005 — Сжать и нормализовать реестр задач

- **Исходный план и проверки.** TASK-A005 Сжать и нормализовать реестр задач

  - Оставить в `tasks/TODO.md` только актуальный roadmap и критерии будущих работ, в
    `tasks/IN_PROGRESS.md` — только текущую задачу, а в `tasks/DONE.md` — компактный индекс
    завершённого с проверяемыми итогами.
  - Перенести полезную подробную историю в один архивный формат либо удалить её, если она
    полностью воспроизводится из Git и не содержит уникальных решений/инструкций восстановления.
  - Устранить повторение одной и той же информации между `tasks/`, `docs/` и README-файлами.

### TASK-A006 — Очистить audit-артефакты и служебный мусор репозитория

- **Исходный план и проверки.** TASK-A006 Очистить audit-артефакты и служебный мусор репозитория

  - Инвентаризировать `docs/audits/`, `.tmp/`, временные XLSX/ZIP/CSV, скриншоты, отчёты тестов,
    логи, дампы и локальные артефакты; до удаления разделить их на обязательные доказательства,
    recovery-материалы и воспроизводимый мусор.
  - Удалить только устаревшие и неиспользуемые файлы, перенести сохраняемое в понятные
    постоянные места и дополнить `.gitignore`, чтобы мусор не накапливался снова.
  - Проверить, что документация, тесты, restore-процедуры и CI не ссылаются на удалённые файлы.

### TASK-A007 — Ввести измеримый baseline качества Laravel backend

- **Исходный план и проверки.** TASK-A007 Ввести измеримый baseline качества Laravel backend

  - Проверить структуру `backend/app`, namespaces, PSR-4, типизацию, зависимости и соответствие
    Laravel conventions; зафиксировать нарушения по модулям и приоритету.
  - Добавить или настроить статический анализ (предпочтительно Larastan/PHPStan) на максимально
    строгом реально поддерживаемом уровне, сохраняя Pint, Composer validation/audit и PHPUnit.
  - Зафиксировать воспроизводимые команды локальной и CI-проверки без baseline, скрывающего
    новые ошибки.

### TASK-A008 — Нормализовать HTTP/API-слой Laravel

- **Исходный план и проверки.** TASK-A008 Нормализовать HTTP/API-слой Laravel

  - Сделать контроллеры тонкими, вынести validation/authorization в Form Requests и Policies,
    унифицировать API Resources, пагинацию, фильтры, сортировку, статусы и формат ошибок.
  - Проверить route model binding, именование маршрутов, вложенность ресурсов, HTTP verbs и
    status codes на соответствие Laravel, REST и CRUD.
  - Удалить мёртвые endpoints/classes и прямые Eloquent/SQL-операции из контроллеров, если они
    принадлежат query/application layer.

### TASK-A009 — Перестроить application/domain services по DRY и SOLID

- **Исходный план и проверки.** TASK-A009 Перестроить application/domain services по DRY и SOLID

  - Найти дублирование в Catalog/import/export, orders, contacts, auth/audit и storage cleanup;
    выделять общие компоненты только при совпадающих правилах, не создавая слои ради слоёв.
  - Разделить слишком крупные сервисы на понятные use cases, validators, queries и
    infrastructure adapters; определить явные транзакционные границы и идемпотентность.
  - Сохранить одно бизнес-ядро Laravel для Admin и Client: интерфейсы доставки не должны
    дублировать бизнес-правила или обращаться к БД в обход application layer.

### TASK-A010 — Проверить модели, БД и целостность данных

- **Исходный план и проверки.** TASK-A010 Проверить модели, БД и целостность данных

  - Пересмотреть Eloquent relationships/casts/scopes, mass assignment, factories/seeders,
    индексы, foreign keys, unique/check constraints, блокировки и конкурентные инварианты.
  - Проверить жизненный цикл legacy product-variant tables и placeholder media fields; удалить
    их только отдельной безопасной миграцией после подтверждённой сверки данных и требований
    Phase 7.
  - Для каждой корректирующей миграции предусмотреть PostgreSQL-проверку, rollback/forward
    policy и отсутствие разрушения существующих данных.

### TASK-A011 — Подтвердить API-only архитектуру и границы Admin/Client

- **Исходный план и проверки.** TASK-A011 Подтвердить API-only архитектуру и границы
  Admin/Client

  - Убедиться, что Laravel не содержит пользовательских Blade/HTML flows, а `web` middleware,
    session/cookie и Sanctum применяются только там, где требуются first-party Admin SPA.
  - Разделить публичные и административные contracts, permissions и rate limits, сохранив общие
    use cases и доменную модель.
  - Проверить, что Phase 10 сможет использовать существующие Catalog/cart/order/contact
    capabilities без копирования бизнес-логики в Nuxt.

### TASK-A012 — Усилить безопасность, аудит и обработку персональных данных

- **Исходный план и проверки.** TASK-A012 Усилить безопасность, аудит и обработку персональных
  данных

  - Повторно проверить auth/session/password reset, RBAC/least privilege, mass-assignment
    protection, rate limits, upload/import boundaries, queue payloads, secrets и ownership
    checks.
  - Проверить маскирование PII в логах, audit trail, exceptions и jobs, а также
    retention/deletion, backup и доступ к данным в пределах ранее принятых требований 152-ФЗ.
  - Закрыть найденные high/critical проблемы до функционального рефакторинга зависимых модулей.

### TASK-A013 — Проверить надёжность очередей, импортов и файлового хранилища

- **Исходный план и проверки.** TASK-A013 Проверить надёжность очередей, импортов и файлового
  хранилища

  - Свести общий lifecycle async operations: prepare, dispatch, progress, retry, terminal state,
    ownership, error report и cleanup; убрать расхождения между типами импорта там, где правила
    общие.
  - Проверить retry/backoff/timeout, транзакции, after-commit dispatch, идемпотентность,
    безопасную работу с ZIP/XLSX и восстановление после остановки worker.
  - Подтвердить отсутствие потерянных/осиротевших файлов и наличие операционной видимости для
    неуспешных cleanup/jobs.

### TASK-A014 — Привести OpenAPI и human-readable API guide к фактическому контракту

- **Исходный план и проверки.** TASK-A014 Привести OpenAPI и human-readable API guide к
  фактическому контракту

  - Автоматически сопоставить все Laravel routes Phases 0–6 с `docs/openapi.json`, включая
    security, parameters, request/response schemas, ошибки, пагинацию и примеры.
  - Сделать OpenAPI каноническим машинным контрактом, а `docs/API.md` — коротким руководством по
    сценариям и нетривиальным правилам без повторения каждой schema.
  - Добавить CI-проверки валидности, route coverage и обнаружения несовместимого contract drift.

### TASK-A015 — Перестроить тестовую пирамиду и CI quality gates

- **Исходный план и проверки.** TASK-A015 Перестроить тестовую пирамиду и CI quality gates

  - Удалить placeholder/дублирующие тесты, разделить unit/feature/integration/contract/e2e и
    закрыть негативные, permission, transaction, concurrency и PostgreSQL-specific сценарии.
  - Проверить детерминированность factories/seeders, изоляцию test DB от локальных данных и
    повторный полный прогон без зависимости от порядка тестов.
  - Сделать обязательными Pint, static analysis, Composer audit, OpenAPI checks, backend suite и
    релевантные PostgreSQL/Redis/queue проверки; устранить flaky-тесты, а не скрывать их retry.

### TASK-A016 — Составить и закрыть матрицу покрытия Backend API → Admin UI

- **Исходный план и проверки.** TASK-A016 Составить и закрыть матрицу покрытия Backend API →
  Admin UI

  - Для каждого административного endpoint/permission указать экран, доступные действия и
    состояния loading/empty/error/forbidden; отдельно пометить backend-only функции, намеренно
    ожидающие Phase 7–10.
  - Проверить навигацию и route guards по фактическим permissions; менеджер не должен видеть
    пустую ссылку либо терять доступ к разрешённой операции из-за чужого permission.
  - Создать адресные follow-up задачи для каждого подтверждённого разрыва до финальной приёмки.

### TASK-A017 — Нормализовать Admin UI-kit перед расширением панели

- **Исходный план и проверки.** TASK-A017 Нормализовать Admin UI-kit перед расширением панели

  - Инвентаризировать tokens и shared-компоненты для кнопок, полей, selects, dialogs, таблиц,
    пагинации, badges, alerts, skeleton/loading/empty/error и destructive confirmations.
  - Заменить локальные копии паттернов общими доступными компонентами, документировать варианты
    и состояния, сохранив визуальную основу TailAdmin Vue и требования
    `docs/UI_DESIGN_REVIEW.md`.
  - Проверить keyboard/focus, screen readers, контраст и responsive 320/640/768/1024/1280 px;
    подтвердить компонентными тестами и независимым UI Design Guard review.

### TASK-A018 — Реализовать рабочее место менеджера по заказам

- **Исходный план и проверки.** TASK-A018 Реализовать рабочее место менеджера по заказам

  - Добавить permission-safe order list/show API и заменить `/orders` placeholder на
    list/detail, snapshots, contacts/delivery, transitions/history, payments и comments.

### TASK-A019 — Реализовать рабочее место менеджера по обращениям

- **Исходный план и проверки.** TASK-A019 Реализовать рабочее место менеджера по обращениям

  - Добавить contacts navigation и list/detail для callback, email и partner requests с filters,
    assignment, statuses, history и comments under `contacts.view/manage`.

### TASK-A020 — Провести финальную регрессию Interim Audit и разрешить переход к Phase 7

- **Исходный план и проверки.** TASK-A020 Провести финальную регрессию Interim Audit и разрешить
  переход к Phase 7

  - Повторить clean-environment backend/Admin/Compose, PostgreSQL concurrency, Redis/queue,
    import/export, OpenAPI и key end-to-end scenarios.
  - Подтвердить отсутствие undocumented gaps, high/critical findings, stale links и temporary
    files.
  - Заблокирована результатами `TASK-A021` и `TASK-A022`; evidence и условия повторной приёмки —
    в [`docs/INTERIM_AUDIT_FINAL.md`](../docs/INTERIM_AUDIT_FINAL.md).

### TASK-A021 — Стабилизировать проверку каталога ответственных обращений

- **Исходный план и проверки.** TASK-A021 Стабилизировать проверку каталога ответственных
  обращений

  - Устранить недетерминированное ожидание порядка в `ContactAssignmentTest`: проверять состав,
    eligibility и контракт сортировки отдельно, не меняя поведение API без обновления OpenAPI.
  - Повторить полный backend suite дважды.

### TASK-A022 — Обеспечить запуск Admin Playwright E2E в локальном Compose

- **Исходный план и проверки.** TASK-A022 Обеспечить запуск Admin Playwright E2E в локальном
  Compose

  - Добавить в образ/команду необходимые зависимости Chromium либо выделить поддерживаемый
    тестовый runner; production/dev Admin workflow не должен терять работоспособность.
  - Подтвердить clean-install, полный E2E и axe scan в Compose без environment failures.

## Повторный аудит этапов 0–6

Записи TASK-A045–TASK-A050 относятся к повторному аудиту от 2026-09-14.

### TASK-A042 — Устранение инцидента с дампами тестовых баз

- **Результат.** Database dumps удалены из текущего дерева, public branches и tags;
  credentials/sessions локальной test-базы инвалидированы, history/secret gates и encrypted
  restore runbook закреплены. Остаточная доступность исключительно тестовых объектов через
  четыре GitHub-managed PR refs принята владельцем без удаления PR. Evidence:
  [`SECURITY_INCIDENT_2026-09-14.md`](../docs/SECURITY_INCIDENT_2026-09-14.md).
- **Исходный план и проверки.** TASK-A042 Удалить опубликованные дампы БД и закрыть incident
  утечки

  - Без вывода содержимого инвентаризировать четыре отслеживаемых PostgreSQL dump-файла и все их
    Git-объекты. Считать административные записи, password hashes, session payloads и audit
    snapshots скомпрометированными, пока не доказано обратное.
  - После отдельного подтверждения destructive history rewrite удалить dump blobs из текущего
    дерева, всех refs и публичной Git-истории; добавить обязательные ignore/secret-scan gates и
    хранить recovery backups только вне репозитория в шифрованном хранилище с контролем доступа.
  - Инвалидировать затронутые sessions/reset tokens, сменить пароли административных аккаунтов и
    ротировать `APP_KEY`/связанные секреты по подтверждённому содержимому дампов. Зафиксировать
    incident timeline, внешние копии/forks/caches, ответственного и результат проверки очистки.
  - Обновить безопасный restore runbook и доказать восстановление из нового backup-канала без
    помещения архива или чувствительных значений в Git, CI logs либо task evidence.

- **Исторический контекст.** Этап «Follow-up повторного аудита Phases 0–6 — 2026-09-14».
  Функциональная приёмка Phases 0–6 сохраняется, однако повторная проверка выявила один
  критический security incident и несколько пробелов в lifecycle данных и production-like
  проверках. `TASK-A042` блокирует публикацию новых изменений до закрытия incident. Остальные
  задачи выполняются в указанном порядке зависимостей; подробное evidence находится в
  [`docs/INTERIM_AUDIT_FINAL.md`](../docs/INTERIM_AUDIT_FINAL.md).

### TASK-A043 — Политика жизненного цикла персональных данных

- **Результат.** ADR-014, threat model и retention/deletion matrix приняты для реализации;
  персоналии, юридическая проверка и provider evidence сохранены как blocking pre-production
  gate `TASK-090`/`TASK-145`, а safe defaults не разрешают production apply.
- **Исходный план и проверки.** TASK-A043 Утвердить политику жизненного цикла персональных
  данных

  - Зафиксировать инженерный baseline сроков и правовых оснований для заказов, обращений,
    комментариев, workflow history, administrative snapshots, sessions, failed jobs, логов и
    backups; окончательную юридическую проверку выполнить до production activation.
  - Зафиксировать threat model и решение по encryption at rest, key management, поиску по
    зашифрованным полям, backup-копиям, доступу, выгрузке и уничтожению данных. Не считать
    application encryption самостоятельным подтверждением соответствия 152-ФЗ.
  - Принять ADR и проверяемую retention/deletion matrix до необратимой анонимизации либо
    удаления.
  - Принято 2026-09-24: ADR-014, threat model и проверяемая матрица утверждены для реализации.
    Персоналии, юридическая проверка и provider evidence перенесены в обязательный
    pre-production gate `TASK-090`/`TASK-145`; safe defaults до его прохождения запрещают
    production apply.

### TASK-A044 — Контроль жизненного цикла персональных данных

- **Результат.** Реализованы bounded/idempotent retention commands для orders, contacts и
  technical storage, legal holds/exceptions, PII-safe evidence, versioned-HMAC tombstones,
  scheduler и synthetic restore replay; SQLite/PostgreSQL проверки подтверждают boundary,
  locking, rollback и immutability. Production apply остаётся закрыт gate `TASK-090`/`TASK-145`.
- **Исходный план и проверки.** TASK-A044 Реализовать утверждённые retention, anonymization и
  deletion controls для ПДн

  - На основе `TASK-A043` реализовать отдельные application services/commands для заказов,
    обращений и связанных history/comments без обхода permissions, audit и юридически
    обязательных сроков; операции должны быть идемпотентными, bounded и безопасными для
    повторного запуска.
  - Добавить scheduler, dry-run/metrics, failure visibility и PostgreSQL tests; исключить PII из
    command output, logs, queue payloads и аналитических агрегатов.
  - Обновить `DATABASE.md`, `LOGGING.md`, `OPERATIONS.md` и recovery/backup правила; подтвердить
    результат на обезличенных fixtures и в restore exercise.
  - Закрыто 2026-09-24: repository-side controls, scheduler, evidence, PostgreSQL checks и
    synthetic restore replay реализованы. Production activation остаётся отдельным fail-closed
    gate `TASK-090`/`TASK-145` и не входит в критерий завершения этой implementation-задачи.

### TASK-A045–A050 — Интеграционные проверки в окружении, близком к production

- **Результат.** Защищены cart tokens и TTL; усилены OpenAPI compatibility, lock-aware
  dependency bootstrap, PostgreSQL feature suite, реальная Redis delivery и Admin full-stack
  smoke. Актуальные gates: [`CI.md`](../docs/CI.md).

### TASK-A045 — Защитить bearer-токены и ограничить срок жизни гостевых корзин

- **Исходный план и проверки.** TASK-A045 Защитить bearer-токены и ограничить срок жизни
  гостевых корзин

  - Хранить необратимый HMAC/hash `X-Cart-Token` вместо raw bearer-токена, сохранив текущий wire
    contract; предусмотреть безопасную migration/expiration strategy для существующих корзин.
  - Утвердить configurable TTL для пустых, брошенных и оформленных корзин и добавить bounded
    scheduled cleanup без удаления активной корзины во время конкурентного add/update/checkout.
  - Закрепить ownership, expiry, replay/concurrency, индекс и cleanup tests на SQLite и
    PostgreSQL; обновить OpenAPI, `API.md`, `DATABASE.md` и operations visibility.
  - Реализовано 2026-09-15: raw tokens мигрируются в HMAC-SHA-256, lifecycle/TTL и bounded
    hourly cleanup синхронизированы row locks; SQLite contract tests и отдельный PostgreSQL
    concurrency/index suite добавлены в CI.

### TASK-A046 — Усилить семантическую и compatibility-проверку OpenAPI

- **Исходный план и проверки.** TASK-A046 Усилить семантическую и compatibility-проверку OpenAPI

  - Подключить воспроизводимый OpenAPI 3.1 validator/linter, проверяющий `$ref`, schemas,
    formats, parameters, request/response media types и уникальность `operationId`, а не только
    JSON parse и совпадение route registry.
  - Заменить поверхностный compatibility check на рекурсивное сравнение request/response
    schemas, типов, required/nullable, enum, bounds, parameters, headers и status codes с
    корректной классификацией breaking/non-breaking изменений.
  - Обычный patch/minor version bump не должен автоматически разрешать удаление operation или
    несовместимый wire contract. Закрепить сам checker mutation/fixture-тестами и требовать
    явный migration plan для разрешённого breaking change.
  - Реализовано 2026-09-15: закреплённый Redocly OpenAPI 3.1 gate и project conventions
    проверяют semantics/formats/media types; направленно-рекурсивный checker и mutation fixtures
    покрывают request/response schemas, parameters, headers/status/security. Breaking разрешён
    только major bump с явным versioned migration plan.

### TASK-A047 — Сделать Compose bootstrap зависимостей lock-aware

- **Исходный план и проверки.** TASK-A047 Сделать Compose bootstrap зависимостей lock-aware

  - Заменить проверки только наличия `vendor/autoload.php`, `vite` или `nuxt` на
    детерминированную сверку `composer.lock`/`package-lock.json` с содержимым named volumes для
    backend, queue, scheduler, Admin и Client.
  - Гарантировать, что `docker compose up --build` после изменения lock-файла устанавливает
    точный набор зависимостей либо завершается с понятной ошибкой, не оставляя частично рабочие
    сервисы.
  - Добавить clean-volume и stale-volume smoke tests, описать recovery без ручного удаления
    рабочих данных и синхронизировать `ENVIRONMENT.md`/`CI.md`.
  - Реализовано 2026-09-15: единый fail-closed bootstrap хранит атомарный fingerprint manifest,
    lock-файла и runtime в dependency volume, сериализует общий Composer install и запускает
    application process только после успешного `composer install`/`npm ci`. Lock-файлы являются
    image rebuild inputs; отдельный CI smoke проверяет clean/stale volumes и безопасный
    recovery.

### TASK-A048 — Прогонять Laravel feature suite на PostgreSQL

- **Исходный план и проверки.** TASK-A048 Прогонять Laravel feature suite на PostgreSQL

  - Добавить безопасный CI job для полного либо обоснованно разделённого backend feature suite
    на отдельной PostgreSQL database; существующий SQLite suite оставить быстрым feedback, а не
    единственным доказательством большинства HTTP/business сценариев.
  - Исключить destructive доступ к development/production DB теми же fail-closed guards, что и у
    текущих integration tests; обеспечить deterministic reset и отсутствие зависимости от
    порядка.
  - Зафиксировать PostgreSQL-specific различия constraints, JSON, decimal, locking и
    transactions; не скрывать несовместимые тесты условными skip без адресной follow-up задачи.
  - Реализовано 2026-09-16: отдельный blocking CI job поднимает PostgreSQL 17 с
    `agatceramic_feature_test`, fail-closed проверяет окружение, делает deterministic reset и
    запускает все 229 feature tests в воспроизводимом случайном порядке. Без skip исправлены
    выявленные PostgreSQL-различия signed `smallint`, JSON equality и URL encoding.

### TASK-A049 — Проверить реальную доставку queue jobs через Redis worker

- **Исходный план и проверки.** TASK-A049 Проверить реальную доставку queue jobs через Redis
  worker

  - В изолированном CI/Compose profile отправить representative import, storage cleanup и order
    confirmation jobs через реальную Redis queue и дождаться обработки отдельным worker process,
    не вызывая `handle()` напрямую.
  - Проверить after-commit dispatch, serialization только разрешённых identifiers,
    retry/backoff, terminal failure, `failed_jobs`, stale-dispatch recovery и отсутствие
    дублей/потери cleanup.
  - Использовать bounded timeouts и диагностический output без PII; сохранить быстрые fake/sync
    tests для unit/feature уровня.
  - Реализовано 2026-09-16: отдельный blocking Compose/CI profile с эфемерными PostgreSQL и
    Redis доставляет representative import, cleanup и order confirmation jobs отдельным workers;
    84 assertions покрывают after-commit, identifier-only payloads, retry/backoff, terminal
    failure/`failed_jobs`, stale redispatch и идемпотентную duplicate delivery.

### TASK-A050 — Добавить минимальный full-stack smoke Admin SPA → Laravel API

- **Исходный план и проверки.** TASK-A050 Добавить минимальный full-stack smoke Admin SPA →
  Laravel API

  - В отдельном test profile поднять production build Admin, Laravel, PostgreSQL и Redis;
    создать изолированные fixtures и пройти реальный Sanctum CSRF/login/logout flow без
    `page.route()` mocks.
  - Проверить по одному representative read/mutation сценарию для Catalog, orders и contacts,
    включая permissions и стандартный error envelope. Не дублировать полный visual suite.
  - Не помещать credentials/PII fixtures в repository или logs; обеспечить cleanup и блокирующий
    CI result. UI Design Guard нужен только если исправление smoke findings изменит интерфейс.
  - Реализовано 2026-09-16: отдельный blocking Compose/CI profile поднимает production build
    Admin, Laravel, эфемерные PostgreSQL/Redis и проходит настоящий Sanctum CSRF/login/logout
    без API mocks. Browser проверяет Catalog read/create, orders/contacts read/status mutation,
    permissions и стандартные `401/403` envelopes; runtime credentials живут во временном volume
    с mode `0600`, синтетические PII — только в PostgreSQL tmpfs, trace/screenshots/video
    отключены, cleanup выполняется через `if: always()`.

## Архитектура и контроль качества

### TASK-A051 — Нормализация реестра задач

- **Результат.** `TODO` содержит только будущие работы, исторические audits явно отделены от
  текущего состояния, а CI проверяет внутренние Markdown-ссылки и запрещённые tracked artifacts.
- **Исходный план и проверки.** TASK-A051 Нормализовать task ledger и исторические audit reports

  - Выполнить обещание `TASK-A005`: оставить в `TODO.md` только незавершённые задачи, а
    завершённые `TASK-A001`–`TASK-A041` держать в компактном `DONE.md`/Git без второго полного
    roadmap.
  - Пометить audit evidence как историческое либо обновить изменяемые счётчики маршрутов, файлов
    и тестов; убрать противоречия между `CURRENT_STATE.md`, `INTERIM_AUDIT_FINAL.md`,
    специализированными audit reports и фактическими CI gates.
  - Сохранить русский основным языком канонической документации и добавить автоматическую
    проверку внутренних Markdown links и запрещённых tracked artifacts.

### TASK-A053 — Явные зависимости backend

- **Результат.** Jobs, bootstrap, validation, console и Controllers переведены на
  constructor/method injection; тесты Jobs используют container invocation, а неизбежный
  `failed()` adapter изолирован и протестирован.
- **Исходный план и проверки.** TASK-A053 Устранить скрытые зависимости и test-driven production
  API

  - Заменить `app()`/`resolve()` в обычном production flow на явный constructor/method
    injection.
  - Убрать nullable service-аргументы и container fallback, добавленные ради прямых
    legacy-вызовов Jobs; тесты перевести на реальный production entry point/container
    invocation.
  - Заменить глобальные `request()`/`auth()` в Controllers на типизированные зависимости. Для
    неизбежных Laravel lifecycle callbacks оставить минимальный adapter, комментарий и тест.
  - Реализовано 2026-09-16: Jobs, bootstrap, validation, console и Controller flows используют
    явный constructor/method injection; import Job tests вызывают production `handle()` через
    container. Только Laravel `failed()` callbacks оставляют документированный узкий container
    adapter, покрытый отдельными unit-тестами; публичный API-контракт не изменён.

### TASK-A054 — Слой чтения backend

- **Результат.** Многоусловные admin filters/search/sort и audit metadata enrichment вынесены в
  Query objects; eager loading, PostgreSQL indexes и feature-покрытие фильтров закреплены без
  изменения API-контрактов.
- **Исходный план и проверки.** TASK-A054 Вынести нетривиальные admin read queries из
  Controllers

  - Вынести многоусловные filters/search/sort и metadata enrichment для audit logs, orders,
    contact requests, admin users и других list endpoints в Query objects.
  - Оставить простой локальный CRUD query в Controller там, где новый слой не улучшает код.
  - Исключить N+1, проверить PostgreSQL indexes и сохранить текущие response/OpenAPI contracts;
    каждый фильтр покрыть feature-тестом.
  - Реализовано 2026-09-16: сложные admin reads для audit logs, orders, contacts, users,
    assignee catalogue и product relation candidates вынесены в Query objects с eager loading и
    пакетным metadata enrichment. Добавлены составные PostgreSQL indexes для equality filters с
    сортировкой; все документированные фильтры и пагинация покрыты feature-тестами без изменения
    HTTP/OpenAPI-контрактов.

### TASK-A055 — Архитектурные проверки backend

- **Результат.** PHP AST gate блокирует обратные зависимости слоёв, запрещённые
  DB/Eloquent/service-locator/helper операции в Controllers и stale allowlist; size/complexity
  findings публикуются для review.
- **Исходный план и проверки.** TASK-A055 Автоматизировать backend architecture guardrails

  - Добавить проверку направлений зависимостей между HTTP, application, data/integration и
    presentation слоями.
  - Запретить в Controllers DB transactions/mutations, service locator и глобальные request/auth
    helpers; временный allowlist допускается только с номером задачи на удаление долга.
  - Добавить отчёт по чрезмерному размеру/complexity классов и методов с review-порогами из
    `backend/AGENTS.md`, подключить guard к обязательному CI и документировать локальную
    команду.
  - Реализовано 2026-09-16: PHP AST guard проверяет направления слоёв и запрещённые операции в
    Controllers, task-bound allowlist отклоняет некорректный и stale debt, а size/complexity
    review report выполняется обязательной Composer-командой в CI. Auth application service
    больше не зависит от Form Requests/HTTP session lifecycle.

### TASK-A056 — Аудит зависимостей Client

- **Результат.** Устранено падение Client CI после `f97a4c0`: совместимые версии
  `brace-expansion`, `undici` и `devalue` обновлены только в lock-файле. Чистые install, audit
  (0 vulnerabilities), Nuxt typecheck и SSR build прошли в изолированном Linux на Node 24.19.0;
  evidence и команды — в `docs/CI.md`.
- **Результат.** **Выполнено 2026-11-24: повторная проверка upstream-исправлений Client и
  доступное обновление зависимостей.** @vercel/nft 1.11.12, glob 14.0.6 и его minimatch 11.0.9
  обновлены только в lock; Nuxt 4.6.4 и audit high gate сохранены. Промежуточный audit: 10 → 8
  moderate, 0 low/high/critical. Clean npm ci, npm ls, typecheck/format/SSR build, 7 Node tests
  и 2 dev E2E PASS. В первом полном production E2E прошло 229 из 230 сценариев. Сбой
  клавиатурного выбора бренда воспроизведён со старым lock, исправлено ожидание загрузки
  вариантов в тесте. Повторный полный production E2E 230/230 PASS. Исправлены четыре ложные
  ошибки Markdown anchors и исключены три сгенерированных .pyc. Repository hygiene PASS.
  Независимое dependency review без блокирующих замечаний.
- **Результат.** **Выполнено 2026-11-24: оставшаяся ветка minimatch исправлена.** По
  согласованию с владельцем archiver@8.0.0 использует readdir-glob 4.0.0. Обе ветки используют
  minimatch 11.0.9. Чистая установка, полный и production audit с 0 уязвимостей, два
  ZIP-сценария, typecheck, форматирование и SSR build проходят. Итоговые production E2E 230/230
  и dev E2E 2/2. Пункт ожидания закрыт.
  [Отчёт и условия снятия override](../docs/CLIENT_DEPENDENCIES_2026-11-24.md).

## Контент и оформление

### TASK-119 + Phase 7 integration — Главная страница витрины

- **Результат.** SSR-главная использует управляемое содержимое Laravel API: опубликованный
  главный слайдер, секции, изображения, общие шапку/подвал и SEO. В Admin появился раздел
  «Главная сайта» с прямыми ссылками на редакторы баннеров и слайдеров; локальные изображения
  сохранены как начальные значения. Товары и цены ожидают публичного catalog API.

### TASK-090 — Настройки сайта

- **Результат.** Управляемые реквизиты продавца и публикация банковского блока по явному флагу;
  версии оферты, политики ПДн и согласий; закрытый журнал ADR-014 с отдельным permission,
  PostgreSQL immutability и audit trail. Admin `/settings`, публичный API и OpenAPI реализованы.
  Фактические согласования и provider evidence остаются pre-production gate `TASK-145`.
- **Исходный план и проверки.** TASK-090 Настройки сайта

  - Добавить управляемые публичные реквизиты продавца: тип/наименование оператора, ФИО ИП,
    ИНН/ОГРНИП, адрес, телефоны, email и отдельно контролируемые банковские реквизиты.
  - Хранить версии оферты, политики ПДн и текстов согласий; отделить публичные поля от
    admin-only compliance metadata и не публиковать банковские/служебные данные без явной
    настройки.
  - Добавить admin-only operational approval block ADR-014: ответственные, юридический reviewer,
    даты/решения и ссылку на утверждённую версию документа с audit trail.

### TASK-091 — Редактируемые страницы

- **Результат.** Admin CRUD информационных страниц с черновиком по умолчанию, публикацией,
  проверкой slug и аудитом; публичный API выдаёт только опубликованные страницы. Admin
  `/content` использует существующий UI-kit. Тело страницы — обычный текст.
- **Исходный план и проверки.** TASK-091 Страницы —

### TASK-092 — Баннеры

- **Результат.** Admin CRUD баннеров с черновиком по умолчанию, публикацией, проверкой HTTP(S)
  ссылок и аудитом; публичный API выдаёт только опубликованные баннеры. Изображение задаётся
  внешним URL до `TASK-096` Media Library. Admin `/content` содержит отдельный раздел баннеров.
- **Исходный план и проверки.** TASK-092 Баннеры —

### TASK-093 — Слайдеры

- **Результат.** Admin CRUD именованных подборок баннеров с порядком, публикацией и аудитом;
  публичный API по slug выдаёт только опубликованный слайдер и опубликованные баннеры. Admin
  `/content` содержит раздел слайдеров.
- **Исходный план и проверки.** TASK-093 Слайдеры —

### TASK-094 — Справочник магазинов

- **Результат.** Admin CRUD магазинов с черновиком по умолчанию, адресом, телефоном и аудитом;
  публичный API выдаёт только опубликованные магазины. Admin `/content` содержит раздел
  магазинов.
- **Исходный план и проверки.** TASK-094 Магазины —

### TASK-095 — Часы работы

- **Результат.** Для каждого магазина хранится семь дней недели; admin заменяет расписание
  атомарно с проверкой интервалов и аудитом. Публичный API отдаёт расписание вместе с
  опубликованным магазином.
- **Исходный план и проверки.** TASK-095 Часы работы —

### TASK-096 — Медиатека

- **Результат.** Управляемые изображения/PDF, WebP thumbnails, audit, RBAC и безопасное удаление
  через durable cleanup. FK для изображений категорий/логотипов брендов, отдельные упорядоченные
  привязки документов и managed изображение баннера с legacy URL fallback. Admin `/media`, выбор
  медиа в формах и OpenAPI.
- **Исходный план и проверки.** TASK-096 Медиатека

  - Доставлять изображения категорий, логотипы брендов и документы через управляемые media
    references; до добавления foreign keys сверить все существующие непустые placeholders.

### TASK-C001 — Рабочая область контента

- **Результат.** Согласованный UX-контракт закреплён в `docs/CONTENT_WORKSPACE_UX.md`; Admin
  `/content` получил полноширинную адаптивную трёхзонную оболочку, выбор страницы по URL и
  встроенный редактор главной. Точный просмотр черновика запланирован в `TASK-C005`; текущая
  зона честно сообщает об этом. Проверены Admin build, lint, 50 unit, 6 сценарных E2E и 5
  визуальных baseline-сценариев на Windows/Linux; UI Design Guard блокирующих замечаний не
  нашёл.

### TASK-C002 — Контентные блоки и публичные страницы

- **Результат.** Типизированные упорядоченные блоки, отдельные черновик и опубликованный
  snapshot, явная публикация в Admin, безопасная миграция главной и OpenAPI v4.0. Nuxt
  `/contacts`, `/about`, `/catalog` используют реальные API при SSR, SEO и честные состояния
  загрузки/ошибок/пустых данных. UI Design Guard не нашёл блокирующих замечаний; evidence и
  список файлов — [`TASK_C002_REPORT.md`](../docs/TASK_C002_REPORT.md).
- **Исходный план и проверки.** TASK-C002 Типизированные блоки и публичные страницы

  - Ввести проверяемую модель блоков с порядком и состояниями черновика/публикации; перенести
    главную без потери данных и обновить OpenAPI.
  - Реализовать «Контакты», «О нас» и «Каталог» в Nuxt с данными API, SSR/SEO и проверками.
  - Выполнено 2026-09-30; результаты проверки и изменённые файлы — в
    [`TASK_C002_REPORT.md`](../docs/TASK_C002_REPORT.md).

- **Исторический контекст.** Этап «Content workspace redesign — согласовано 2026-09-30». Целевой
  UX и обязательные правила описаны в
  [`docs/CONTENT_WORKSPACE_UX.md`](../docs/CONTENT_WORKSPACE_UX.md). Работы выполняются
  отдельными законченными задачами, без удаления действующих маршрутов до замены их сценариев.

### TASK-C003 — Редактор контентных блоков

- **Результат.** Редактор типизированных блоков всех страниц и главной,
  порядок/включение/добавление/удаление, сохранение черновика и отдельная публикация.
  Контекстные общие баннеры/слайдеры, выбор и inline-загрузка медиа с `media.manage`, preview и
  защита несохранённых правок. UI Design Guard: блокирующих замечаний нет; проверки и файлы —
  [`TASK_C003_REPORT.md`](../docs/TASK_C003_REPORT.md).
- **Исходный план и проверки.** TASK-C003 Редактор блоков и медиа внутри страниц

  - Настройки блоков, выбор/загрузку медиа, баннеры и слайдеры разместить у страницы, где они
    используются; показывать выбранное медиа и состояния загрузки/ошибок.
  - Сохранить отдельное право `media.manage`; обеспечить повторное использование ресурсов.
  - Выполнено 2026-09-30; проверки и файлы — в
    [`TASK_C003_REPORT.md`](../docs/TASK_C003_REPORT.md).

### TASK-C004 — Редактор общего оформления

- **Результат.** Общие шапка/навигация/подвал вынесены из главной, получили отдельные API и
  публикацию; Nuxt загружает оформление независимо от страницы. Магазины объединены с
  «Контентом», дублирующий вход главной заменён redirect. Панель вида фильтров выделена с
  честным состоянием до TASK-120. UI Design Guard принял результат; проверки, ограничения и
  файлы — [`TASK_C004_REPORT.md`](../docs/TASK_C004_REPORT.md).
- **Исходный план и проверки.** TASK-C004 Общее оформление и магазины в «Контенте»

  - Перенести управление общими шапкой, подвалом и навигацией из редактора главной; оформить
    настройки внешнего вида фильтров отдельно от данных каталога.
  - Сделать магазины частью единой рабочей области и убрать дублирующие входы после проверки.
  - Выполнено 2026-10-01; проверки, границы реализации и файлы — в
    [`TASK_C004_REPORT.md`](../docs/TASK_C004_REPORT.md). Панель вида фильтров выделена;
    действующие настройки подключаются вместе с клиентскими фильтрами в `TASK-120`.

### TASK-C005 — Предпросмотр сохранённых черновиков Nuxt

- **Результат.** Настоящий Nuxt-рендер сохранённых черновиков страницы/оформления с текущей
  Sanctum-сессией и content.manage, no-store/noindex, повторной проверкой доступа и очисткой при
  уходе в фон. Режимы экрана, полноразмерный просмотр и отдельная публичная ссылка; главная
  использует единый блоковый редактор/SEO, legacy UI закрыт. UI Design Guard принял результат;
  проверки и файлы — [`TASK_C005_REPORT.md`](../docs/TASK_C005_REPORT.md).
- **Исходный план и проверки.** TASK-C005 Точный предпросмотр сохранённого черновика

  - Показывать настоящий Nuxt-рендер с анимациями и режимами размеров экрана; доступ к черновику
    ограничить авторизованным сотрудником с `content.manage` и исключить индексацию.
  - Проверить публикацию, отзыв доступа, адаптивность и доступность; закрыть старые UI-входы и
    обновить документацию/правила по итоговому интерфейсу.
  - Выполнено 2026-10-01; реализация, проверки и ограничения — в
    [`TASK_C005_REPORT.md`](../docs/TASK_C005_REPORT.md).

## Рефакторинг Admin перед этапом 7

### TASK-A023–A041 — Итоги рефакторинга Admin

- **Результат.** Admin переведён на feature-слои и source-of-truth UI-kit, усилены
  accessibility/responsive/visual/lint gates и подтверждена повторная приёмка. Исторический
  baseline: [`ADMIN_REFACTORING_BASELINE.md`](../docs/ADMIN_REFACTORING_BASELINE.md).

### TASK-A023 — Зафиксировать baseline Admin и правила миграции

- **Исходный план и проверки.** TASK-A023 Зафиксировать baseline Admin и правила миграции

  - Зафиксировать скриншоты и smoke/axe-проверки `/login`, `/forgot-password`,
    `/reset-password`, `/`, `/profile`, `/products`, `/categories`, `/brands`,
    `/attribute-groups`, `/attributes`, `/employees`, `/roles`, `/permissions`, `/audit-log`,
    `/orders`, `/contacts`, `/content` и `/settings`; включить loading, empty, error, forbidden
    и destructive-dialog состояния там, где они доступны.
  - Создать карту каждого текущего `view`, компонента, composable, store и service: назначение,
    владельца feature и целевой слой. Отдельно зафиксировать сохранённые публичные props/events
    Base-компонентов для безопасной постепенной миграции.
  - Не перемещать код в этой задаче; результат — воспроизводимый baseline, который не позволит
    принять визуальный или accessibility-regression за «чистый рефакторинг».

- **Исторический контекст.** Этап «Admin frontend refactoring — prerequisite for Phase 7». Блок
  повторно открыт после независимого аудита 2026-09-12 и завершён повторной приёмкой 2026-09-13.
  `TASK-A031`–`TASK-A035` и `TASK-A030` закрыли выявленные findings; переход к Phase 7 разрешён.
  Admin приведён к архитектуре из `frontend/admin/AGENTS.md` без изменения подтверждённого
  поведения API, permissions и пользовательских сценариев.

### TASK-A024 — Сформировать стабильный UI-kit и design tokens

- **Исходный план и проверки.** TASK-A024 Сформировать стабильный UI-kit и design tokens

  - Ввести явные слои `styles/`, `components/ui/` и `components/shared/`, сохранив переходные
    adapters для существующих `Base*` компонентов до перевода всех потребителей.
  - Централизовать tokens цветов, типографики, spacing, radius, control heights, borders,
    shadows, transitions и focus ring; удалить зависимость глобального поведения кнопок от
    селекторов `class*` в `style.css`.
  - Реализовать и задокументировать варианты/состояния `UiButton`, `UiInput`, `UiSelect`,
    `UiTextarea`, `UiCheckbox`, `UiRadio`, `UiDialog`, `UiAlert`, `UiBadge`, `UiCard`,
    `UiTable`, `UiField`, `UiLoadingState`, `UiEmptyState`, `UiPagination` и `ConfirmDialog`.

### TASK-A025 — Выделить application shell и auth shell

- **Исходный план и проверки.** TASK-A025 Выделить application shell и auth shell

  - Разделить текущий `AppLayout` на `AdminLayout` и компоненты header/sidebar; создать
    `AuthLayout` для login/forgot-password/reset-password без копирования каркаса и стилей.
  - Вынести общие page header, уведомления, user menu и responsive-navigation в shared/layout
    слой; сохранить route guards, focus management и keyboard-навигацию.
  - Проверить sidebar, header, диалоги и таблицы на 320/640/768/1024/1280 px, включая отсутствие
    непреднамеренного горизонтального overflow.

### TASK-A026 — Нормализовать общие UI-паттерны страниц

- **Исходный план и проверки.** TASK-A026 Нормализовать общие UI-паттерны страниц

  - Заменить локальные копии заголовков, action bars, filters, alerts, status badges, table
    shells, loading/empty/error blocks, пагинации и подтверждений удаления на
    shared/UI-компоненты.
  - Единообразно реализовать label/help/error у полей, `role=status`/`role=alert`, visible
    focus, disabled/loading/success/empty состояния и длинный русский контент.
  - Не переносить доменные правила в UI-kit и не создавать одноразовые wrapper-компоненты.

### TASK-A027 — Рефакторинг feature `products`

- **Исходный план и проверки.** TASK-A027 Рефакторинг feature `products`

  - Превратить `ProductsView.vue` в тонкую route-level композицию; выделить
    `features/products/{components,composables,services,types,validation}`.
  - Разделить редактор на `ProductEditor`, `ProductMainSection`, `ProductAttributesSection`,
    `ProductImagesSection`, `ProductVariantsSection`, `ProductRelationsSection` и
    `ProductReviewSection`; состояние, submit и validation перенести в composables/schema.
  - Устранить горизонтальную прокрутку/обрезание stepper в редакторе на 320 px, сохранив
    доступность шагов, текущий порядок операций, импорт/экспорт и API-contract.

### TASK-A028 — Рефакторинг feature `catalog`

- **Исходный план и проверки.** TASK-A028 Рефакторинг feature `catalog`

  - Последовательно выделить feature-модули categories, brands, attribute-groups и attributes;
    разложить крупные формы и dialogs на логические доменные секции.
  - Вынести DTO/types и validation из Vue-файлов; сохранить services как единственный путь к
    API, не создавая raw HTTP в компонентах.
  - Привести list/detail/form состояния и responsive-представление таблиц к общему паттерну.

### TASK-A029 — Рефакторинг feature `access`, `sales` и `contacts`

- **Исходный план и проверки.** TASK-A029 Рефакторинг feature `access`, `sales` и `contacts`

  - Перевести profile, employees, roles, permissions, audit-log, orders и contacts на тонкие
    pages и feature-level компоненты/composables; Pinia оставить только для действительно
    глобального состояния.
  - Убрать дублирование фильтров, форм, статусов и destructive flows, не изменяя permissions,
    данные заказов, ПДн и audit semantics.
  - Для узких list/detail экранов определить явную responsive-стратегию вместо случайного
    горизонтального скролла.

### TASK-A031 — Исправить mobile sidebar и контроль ошибок рендера

- **Исходный план и проверки.** TASK-A031 Исправить mobile sidebar и контроль ошибок рендера

  - Исключить закрытый mobile sidebar из accessibility tree и Tab-порядка вне desktop; сохранить
    открытие, focus trap, Escape, backdrop, возврат фокуса и desktop-навигацию.
  - Восстановить видимую и доступную иконку удаления; добавить проверки unresolved Vue
    components, browser console errors и `pageerror`, чтобы такие дефекты не проходили E2E
    незамеченными.
  - Проверить sidebar на 320/640/768/1024/1280 px, выполнить build, unit, релевантные E2E/axe,
    responsive visual QA и независимый UI Design Guard review.

### TASK-A032 — Довести design tokens и цветовой контраст до принятого стандарта

- **Исходный план и проверки.** TASK-A032 Довести design tokens и цветовой контраст до принятого
  стандарта

  - Исправить все выявленные WCAG AA contrast failures, включая secondary/muted text, links,
    controls и состояния disabled/hover/focus, без ухудшения визуальной иерархии.
  - Сделать `tokens.css` фактическим source of truth для цветов, spacing, radius, control
    heights, borders, shadows, transitions и focus ring; `@theme` должен ссылаться на tokens, а
    не дублировать необоснованные raw values.
  - Удалить необоснованные исключения `color-contrast` из full-page Axe scan; выполнить visual
    QA обязательных маршрутов на всех контрольных ширинах и независимый UI Design Guard review.

### TASK-A033 — Завершить products migration на UI-kit и feature-owned types

- **Исходный план и проверки.** TASK-A033 Завершить products migration на UI-kit и feature-owned
  types

  - Заменить повторяющиеся raw buttons, page headers, alerts, badges, table/empty/loading
    states, fields, radios и destructive dialogs внутри `products` на UI/shared primitives;
    native elements оставить только там, где это оправдано платформой, например file input и
    progress.
  - Перенести `AttributeDraftValue` и остальные domain/DTO-типы из Vue/service файлов в
    `features/products/types`; composables не должны зависеть от Vue-компонентов.
  - Сохранить API-contract, permissions, импорт/экспорт и порядок операций; расширить
    unit/E2E/axe, проверить 320/640/768/1024/1280 px и пройти независимый UI Design Guard
    review.

### TASK-A034 — Устранить дублирование auth shell

- **Исходный план и проверки.** TASK-A034 Устранить дублирование auth shell

  - Вынести общий auth card, branding, title, description и layout из login, forgot-password и
    reset-password в `AuthLayout` либо один shared auth-компонент без параллельных реализаций.
  - Оставить page-specific формы и workflows во views; сохранить guards, autofocus,
    autocomplete, keyboard navigation, API-contract и состояния loading/success/error.
  - Выполнить build, unit, auth E2E/axe и visual QA трёх маршрутов на всех контрольных ширинах,
    затем получить независимый UI Design Guard review.

### TASK-A035 — Стабилизировать acceptance suite и актуализировать evidence

- **Исходный план и проверки.** TASK-A035 Стабилизировать acceptance suite и актуализировать
  evidence

  - Заменить timer-based loading fixtures на управляемые deferred fixtures и подтвердить
    стабильность повторными параллельными запусками без flaky failures.
  - Добавить воспроизводимое forbidden-state coverage; зафиксировать историческое отклонение
    `TASK-A023`, не переписывая Git-историю.
  - Исправить устаревшие пути/команды в `docs/UI_DESIGN_REVIEW.md`, включить `/contacts` в
    обязательный маршрутный набор и синхронизировать связанную документацию.
  - Дважды подряд выполнить полный локальный Admin suite и один раз Linux Compose suite.

### TASK-A030 — Повторная финальная приёмка Admin frontend refactoring

- **Исходный план и проверки.** TASK-A030 Повторная финальная приёмка Admin frontend refactoring

  - Предварительные исправления `TASK-A031`–`TASK-A035` завершены.
  - Удалить временные compatibility adapters только после перевода всех потребителей; проверить,
    что `views` не содержат raw HTTP, доменных DTO, крупных форм или копий UI primitives.
  - Выполнить полный build, unit, production E2E и axe suite, visual QA обязательных маршрутов и
    independent UI Design Guard review; устранить все blocking findings.
  - Обновить `frontend/admin/AGENTS.md`, `docs/UI_DESIGN_REVIEW.md` и актуальную документацию
    только при изменении фактических правил/контрактов; после этого разрешить Phase 7 — Content.

## Доработки Admin после приёмки рефакторинга

### TASK-A036 — Удалить hardcoded-роли и оставшийся compatibility adapter

- **Исходный план и проверки.** TASK-A036 Удалить hardcoded-роли и оставшийся compatibility
  adapter

  - Использовать полученные от backend названия ролей без frontend-словаря системных slug и
    удалить неиспользуемый service re-export `getRoles`; синхронизировать итоговую документацию
    TASK-A030.
  - Сохранить текущие permissions, маршруты и API-contract; добавить адресную unit/E2E-проверку.

### TASK-A037 — Завершить disabled-контракт UI-kit

- **Исходный план и проверки.** TASK-A037 Завершить disabled-контракт UI-kit

  - Заблокировать вспомогательные действия `UiInput` и `UiSelect` в disabled-состоянии и
    добавить полноценный disabled-контракт для `UiDatePicker` без потери keyboard/focus
    semantics.
  - Обновить UI-kit tests, axe и visual QA затронутых состояний на контрольных ширинах; пройти
    независимый UI Design Guard review.

### TASK-A038 — Вынести orchestration импортов товаров из Vue-компонентов

- **Исходный план и проверки.** TASK-A038 Вынести orchestration импортов товаров из
  Vue-компонентов

  - Перенести state, загрузку, polling, download/upload flow и validation XLSX/ZIP из трёх
    import dialogs в feature composables/validation, оставив компонентам представление и
    события.
  - Не менять API-contract, permissions, лимиты файлов и поведение фоновой обработки; выполнить
    unit, import E2E/axe, responsive QA и независимый UI Design Guard review.

### TASK-A039 — Усилить Admin lint и flaky CI gates

- **Исходный план и проверки.** TASK-A039 Усилить Admin lint и flaky CI gates

  - Добавить воспроизводимые lint и format-check команды в локальный workflow и CI.
  - Не позволять Playwright retry скрывать flaky tests: отключить retries либо включить падение
    CI при flaky-результате; подтвердить два последовательных локальных прогона и Linux Compose
    suite.

### TASK-A040 — Дополнить живую витрину Admin UI-kit

- **Исходный план и проверки.** TASK-A040 Дополнить живую витрину Admin UI-kit

  - Показать на `/ui-kit` все 16 `Ui*`-компонентов, shared-компоненты, значимые варианты,
    состояния и полный набор design tokens без изменения самих UI primitives.
  - Закрепить полноту inventory и tokens unit-тестами; проверить responsive, visual, axe и
    интерактивные состояния локально и в Linux Compose; пройти независимый UI Design Guard
    review.

### TASK-A041 — Восстановить desktop-прокрутку Admin sidebar

- **Исходный план и проверки.** TASK-A041 Восстановить desktop-прокрутку Admin sidebar

  - Сохранить `overflow-y-auto` на desktop и изолировать wheel/trackpad-прокрутку sidebar от
    основной страницы через `overscroll-contain`.
  - Закрепить на viewport 1280×480 переполнение, hover + wheel, отсутствие scroll chaining,
    видимость нижней навигации и переход по ссылке; обновить просмотренные visual baselines.

## Seller UI-kit и оформление Admin

### Оформление уведомлений Seller UI-kit

- **Тип.** Доработка
- **Исходный план и проверки.** Уведомления Seller UI-kit, 2026-10-07: общий стиль карточек без
  тени и с радиусом 16 px; appearance зафиксирован в браузерном тесте и UI-kit. UI Design Guard
  принят; lint/build/scoped format прошли. E2E подтвердил CSS для одного уведомления и стека из
  шести, затем завершился на axe-контрасте утверждённых цветов. Full unit 99/104; полный E2E
  178/306 с несвязанными baseline/axe сбоями. Полный format:check встретил 197 файлов в
  сохранённых `.tmp` отчётах; формат изменённых файлов прошёл. В том же цикле исправлен серый
  фон крестика уведомления внутри диалога: исключён конфликт со стилем dialog-close; профильная
  E2E-регрессия 1/1.

### TASK-A057 — Базовый стиль Seller UI-kit

- **Результат.** Белая основа, синий акцент, прежняя типографика Nunito/Poppins, компактные
  controls, surfaces и единый focus ring. Первоначальная реализация прошла UI Design Guard,
  lint/build, 64 unit, 177 E2E и 77 строгих baseline в каждой Windows/Linux. После уточнения
  типографики тесты и проверки не проводились по указанию владельца. Evidence и ограничения — в
  [TASK_A057_REPORT.md](../docs/TASK_A057_REPORT.md).
- **Исходный план и проверки.** TASK-A057 Перенести визуальные tokens и UI-kit на Seller-стиль

  - Обновить палитру, controls и поверхности через общие компоненты, сохранив прежнюю
    типографику; синхронизировать визуальные правила и проверить `/ui-kit` со всеми состояниями.
  - Завершено 2026-10-01: lint/build, 64 unit, 177 E2E и 77 строгих baseline в каждой из
    Windows/Linux; UI Design Guard принял результат. Типографика затем возвращена по уточнению
    владельца без тестов и проверок по его указанию. Ограничения форматирования и evidence — в
    [`TASK_A057_REPORT.md`](../docs/TASK_A057_REPORT.md).

- **Исторический контекст.** Этап «Admin Seller redesign — план от 2026-10-01». Визуальное
  направление задано владельцем: предоставленные скриншоты Ozon Seller, верхняя навигация и
  подробные рабочие области на всю ширину. План и критерии —
  [`docs/ADMIN_SELLER_REDESIGN_PLAN.md`](../docs/ADMIN_SELLER_REDESIGN_PLAN.md). Первый этап
  завершён; каждый этап требует независимого UI Design Guard-ревью.

### TASK-A058 — Верхняя навигация Admin

- **Результат.** Двухстрочная шапка, текстовые grouped dropdown без иконок, единая конфигурация
  permissions/active routes и компактное меню UiDialog; глобальный sidebar/290 px отступ
  удалены. UI Design Guard принят; lint/build, 64 unit, 196 E2E и 77 strict baseline в каждой
  Windows/Linux. Evidence и ограничения — в [TASK_A058_REPORT.md](../docs/TASK_A058_REPORT.md).
- **Исходный план и проверки.** TASK-A058 Перенести глобальную навигацию в верхнюю шапку

  - Две строки, grouped dropdown и компактное меню; единая конфигурация ссылок, permissions,
    активные разделы и клавиатура; заменить глобальный sidebar/отступ.
  - Завершено 2026-10-01: текстовые группы без иконок, UI Design Guard принят; lint/build, 64
    unit, 196 E2E и 77 strict baseline в каждой Windows/Linux. Результат, изменённые файлы и
    ограничения — в [`TASK_A058_REPORT.md`](../docs/TASK_A058_REPORT.md).

### TASK-A059 — Ширина рабочих областей и таблица товаров

- **Результат.** Общий AdminWorkspace с четырьмя режимами, широкая таблица с полными названиями,
  compact preview, реальными единицами и локальной sticky-прокруткой. UI Design Guard
  Windows/Linux принят; lint/build, 64 unit, 198 E2E и 77 baseline каждой OS. Evidence и
  ограничения — в [TASK_A059_REPORT.md](../docs/TASK_A059_REPORT.md).
- **Исходный план и проверки.** TASK-A059 Ввести режимы ширины и перенести таблицу товаров

  - Разделить обзор, список, редактор и простую форму; использовать товары как эталон подробной
    широкой таблицы, сохранив текущие действия и реальные данные.
  - Завершено 2026-10-01: UI Design Guard Windows/Linux принят; lint/build, 64 unit, 198 E2E и
    77 baseline в каждой OS. Проверки, файлы и ограничения — в
    [`TASK_A059_REPORT.md`](../docs/TASK_A059_REPORT.md).

### TASK-A060 — Списки и детали заказов и обращений

- **Результат.** Широкие таблицы каталога, доступа, аудита и медиа; общий AdminListDetail для
  заказов/обращений. UI Design Guard принят; lint/format/build, 64 unit, 214 Linux E2E, включая
  82 baseline; responsive 320–2560 px. Evidence и ограничения — в
  [TASK_A060_REPORT.md](../docs/TASK_A060_REPORT.md).
- **Исходный план и проверки.** TASK-A060 Перенести остальные списки и list/detail рабочие
  области

  - Каталог, заказы, обращения, сотрудники, роли, права, аудит и медиатека; переиспользовать
    общий табличный паттерн и сохранить permissions/состояния.
  - Завершено 2026-10-01: UI Design Guard принят; lint/format/build, 64 unit, 214 Linux E2E
    (включая 82 baseline), responsive 320–2560 px. Результат, файлы и ограничения — в
    [`TASK_A060_REPORT.md`](../docs/TASK_A060_REPORT.md).

### TASK-A061 — Редактор контента и обзорные экраны Admin

- **Результат.** Общий AdminEditorLayout по доступной ширине, настоящий Nuxt-preview,
  dashboard/магазины1280 и формы960. UI Design Guard принят; lint/format/build, 64 unit, 221
  Linux E2E (82 strict baseline), real Admin/Nuxt3, Client preview6+dev2. Evidence и ограничения
  — в [TASK_A061_REPORT.md](../docs/TASK_A061_REPORT.md).
- **Исходный план и проверки.** TASK-A061 Адаптировать контент, dashboard и простые формы

  - Раскрыть зоны редактора и настоящий Nuxt-preview по доступной ширине; сохранить dirty
    guards/публикацию; ограничить ширину обзорных и коротких форм.
  - Завершено 2026-10-01: UI Design Guard принят; lint/format/build, 64 unit, 221 Linux E2E (82
    strict baseline), real Admin/Nuxt 3/3, Client preview production 6/6 и development 2/2;
    responsive 320–2560 px. Результат, файлы и ограничения — в
    [`TASK_A061_REPORT.md`](../docs/TASK_A061_REPORT.md).

### TASK-A062 — Финальная приёмка Seller UI-kit

- **Результат.** Независимый UI Design Guard принял Linux/macOS; 64 unit, lint/format/build, 223
  E2E каждой OS (83 baseline/UI-kit/responsive), 20 маршрутов ×8 ширин с full axe. Darwin
  baseline обновлён после review; UIKit landmarks и test resize race исправлены. Реальный Nuxt3,
  Client preview6/dev2. Windows не проверен; evidence и ограничения — в
  [TASK_A062_REPORT.md](../docs/TASK_A062_REPORT.md).
- **Исходный план и проверки.** TASK-A062 Выполнить финальную приёмку Seller-редизайна

  - Полный lint/format/build/unit/E2E, axe, визуальная сверка и все маршруты; размеры 320–2560
    px, UI Design Guard и актуальная документация результата.
  - Завершено 2026-10-01: UI Design Guard принят для Linux/macOS; lint/format/build, 64 unit,
    223 E2E каждой OS (83 baseline/UI-kit/responsive), 20 маршрутов × восемь ширин с axe, real
    Admin/Nuxt 3/3, Client preview 6/6 + dev 2/2. Windows baseline не проверен; файлы, evidence
    и ограничения — в [`TASK_A062_REPORT.md`](../docs/TASK_A062_REPORT.md).

### TASK-A057–TASK-A062 — Единый контейнер Admin

- **Дата завершения.** 2026-10-02
- **Результат.** Общий контейнер 1280 для меню и нетабличных блоков всех страниц, широкие
  рабочие таблицы; детали заказов/обращений ниже с focus/scroll и возвратом, content 3 зоны
  от 1240. UI Design Guard принял macOS/Linux/realNuxt; lint/format/build, 64 unit, 242 E2E
  каждой OS, 3 real-preview. 28 platform baseline приняты до обновления; Windows не проверен.
  [Отчёт и файлы](../docs/ADMIN_CONTAINER_REFINEMENT_REPORT.md).
- **Исходный план и проверки.** Доработка TASK-A057–TASK-A062 от 2026-10-02: единый контейнер
  меню и всех нетабличных блоков, широкие рабочие таблицы. Актуальный результат доработки —
  [отчёт](../docs/ADMIN_CONTAINER_REFINEMENT_REPORT.md).

### TASK-A058/A062 — Уточнение шапки Admin

- **Дата завершения.** 2026-10-02
- **Результат.** Иконки и подменю по наведению, группы264/504/744, popup320, поиск удалён,
  divider в контейнере; общий UiPopover с keyboard/touch/viewport. UI Design Guard принят, 112
  эталонов согласованы до обновления; lint/format/build, 64 unit, 250 строгих E2E каждой
  macOS/Linux, 3 real-preview. [Отчёт и файлы](../docs/ADMIN_HEADER_REFINEMENT_REPORT.md).
- **Исходный план и проверки.** Доработка TASK-A058/A062 от 2026-10-02: шапка по второму
  референсу. Серые иконки с hover popup, подменю по наведению с шириной 1/2/3 колонок, удалён
  глобальный поиск, разделитель внутри контейнера. UI Design Guard принят; lint/format/build, 64
  unit, 250 E2E каждой macOS/Linux, real Nuxt3.
  [Отчёт](../docs/ADMIN_HEADER_REFINEMENT_REPORT.md).

### TASK-A057/A062 — Мягкое выделение активных полей и фокуса

- **Дата завершения.** 2026-10-02
- **Результат.** Общие focus tokens: край1 px и halo14%, selected radio/checkbox primary200/25,
  без двойного outline; keyboard/error/disabled/forced-colors сохранены. UI Design Guard принят,
  16 эталонов согласованы до замены; lint/format/build, 64 unit, 255 строгих E2E каждой
  macOS/Linux, real Nuxt3. [Отчёт и файлы](../docs/ADMIN_SOFT_FOCUS_REFINEMENT_REPORT.md).
- **Исходный план и проверки.** Доработка TASK-A057/A062 от 2026-10-02: мягкие active/focus
  состояния. Общие tokens/styles, спокойные selected wrappers, один прозрачный halo;
  keyboard/error/disabled/forced-colors сохранены. UI Design Guard принят, 16 platform baseline
  согласованы до замены; lint/format/build, 64 unit, 255 строгих E2E каждой macOS/Linux, real
  Nuxt3. [Отчёт](../docs/ADMIN_SOFT_FOCUS_REFINEMENT_REPORT.md).
- **Исходный план и проверки.** Доработка TASK-A057/A062 от 2026-10-02: уведомления справа
  сверху. Общие UiNotification/Host для сообщений страниц и диалогов, paused auto-dismiss,
  ручное закрытие и focus/modal accessibility. UI Design Guard принят, 28 platform baseline
  согласованы до замены; lint/format/build, 69 unit, 258 строгих E2E каждой macOS/Linux, real
  Nuxt3. [Отчёт](../docs/ADMIN_NOTIFICATION_REFINEMENT_REPORT.md).

### TASK-A057/A062 — Всплывающие уведомления

- **Дата завершения.** 2026-10-02
- **Результат.** Общий правый верхний стек UiNotification/Host для операционных сообщений
  страниц/dialogs, paused auto-dismiss, manual close, modal ownership и focus к живому
  source/trigger. UI Design Guard принят, 28 эталонов согласованы до замены; lint/format/build,
  69 unit, 258 строгих E2E каждой macOS/Linux, real Nuxt3.
  [Отчёт и файлы](../docs/ADMIN_NOTIFICATION_REFINEMENT_REPORT.md).

### TASK-A057/A062 — Автоматическое закрытие уведомлений

- **Дата завершения.** 2026-10-04
- **Результат.** Все tones закрываются через 5 секунд; hover/focus/hidden tab приостанавливают
  оставшееся время. UI Design Guard — code review accepted; targeted tests 10/10,
  lint/build/scoped format PASS. Полные unit/E2E имеют несвязанные ошибки; details в
  [отчёте](../docs/ADMIN_NOTIFICATION_REFINEMENT_REPORT.md).
- **Исходный план и проверки.** Доработка уведомлений от 2026-10-04: все tones автоматически
  скрываются через 5 секунд; hover, focus и скрытая вкладка приостанавливают оставшееся время.
  Проверки и UI Design Guard — в [отчёте](../docs/ADMIN_NOTIFICATION_REFINEMENT_REPORT.md).

### TASK-A059/A060/A062 — Рабочие таблицы без боковых отступов

- **Дата завершения.** 2026-10-02
- **Результат.** Общий UiTable fullBleed компенсирует активный gutter layout для 12 рабочих
  списков; controls/pagination/details и embedded tables сохраняют контейнер. UI Design Guard
  принял 24 эталона до замены и реальные 602 px снимки. Lint/format/build, 69 unit и 258 строгих
  E2E каждой macOS/Linux, real Nuxt3 пройдены на изолированной версии.
  [Отчёт и файлы](../docs/ADMIN_TABLE_FULL_BLEED_REPORT.md).
- **Исходный план и проверки.** Доработка TASK-A059/A060/A062 от 2026-10-02: рабочие таблицы без
  боковых отступов, controls и пагинация в контейнере. UI Design Guard принят, 24 platform
  baseline согласованы до замены; lint/format/build, 69 unit, 258 строгих E2E каждой
  macOS/Linux, real Nuxt3. [Отчёт](../docs/ADMIN_TABLE_FULL_BLEED_REPORT.md).

### Правило утверждённых визуальных стилей

- **Дата завершения.** 2026-10-06
- **Тип.** Доработка
- **Результат.** в корневом и Admin `AGENTS.md` зафиксировано, что цвета и стили, выбранные
  владельцем, нельзя самостоятельно менять из-за замечаний аудита или собственного решения;
  конфликт документируется до получения прямого указания.
- **Исходный план и проверки.** Правило утверждённых визуальных стилей, 2026-10-06: корневой и
  Admin `AGENTS.md` требуют сохранять выбранные владельцем цвета и стили. Контрастные конфликты
  нужно документировать и передавать владельцу до визуальной коррекции.

### TASK-A087 — Подсказка выбора групп вариантов товара и вторичные действия

- **Дата завершения.** 2026-10-04
- **Результат.** пояснено, как выбрать существующую группу или переключиться на «Новую группу»;
  селектор растянут на всю ширину, кнопки «Удалить группу» и «Не объединять» вторичные,
  «Сохранить группу» основная; селектор занимает полную ширину, его меню показано поверх
  карточки. Escape закрывает сначала меню, а подсказка связана с селектором через
  `aria-describedby`. По уточнению владельца «Удалить группу» использует `danger-ghost`, «Не
  объединять» — `surface` из UI-kit. Disabled-состояние удаления остаётся нейтральным. UI Design
  Guard accepted. Lint, format и build passed; 7 целевых E2E passed на ширинах 320–1280 px и для
  похожих товаров. Полный E2E: 252/299 passed, 47 упали на baseline и других несвязанных
  сценариях. Unit suite: 89 passed, 2 не относящихся к diff failure в `authCard.test.ts` и
  `uiKitShowcase.test.ts`.

### TASK-A088 — Единая поверхность модальных окон Admin

- **Дата завершения.** 2026-10-04
- **Результат.** убраны горизонтальные линии между шапкой, содержимым, подвалом и внутри
  модальных окон; правило также охватывает портальные select-меню из диалогов. Сохранены текущие
  отступы и боковые контуры. Обновлён UI Kit. UI Design Guard принял изменения без замечаний.
  Lint, build и scoped Prettier прошли; целевые проверки меню и разделителей прошли на 320, 640,
  768, 1024 и 1280 px (5/5). Полный E2E: 253 сценария прошли; оставшиеся падения относятся к
  baseline и другим сценариям. Unit suite: 89 passed, 2 ранее существовавших failures в
  `authCard.test.ts` и `uiKitShowcase.test.ts`.

### TASK-A089 — Обычный вид диалогов подтверждения

- **Дата завершения.** 2026-10-04
- **Результат.** пояснение в общем `ConfirmDialog` отображается простым текстом в теле окна,
  destructive кнопка остаётся красной, «Отмена» и подтверждение располагаются рядом. Ошибки
  по-прежнему выводятся уведомлением с alert-семантикой. UI Design Guard принял изменение. Lint,
  build, целевой unit test и целевые E2E на ширинах 320/640/768/1024/1280 px прошли; полный E2E
  — 260 passed, 43 прежних failures на baseline и независимых сценариях. Unit suite: 89 passed,
  2 прежних failure в `authCard.test.ts` и `uiKitShowcase.test.ts`.

### TASK-A090 — Управление подсказками действий

- **Дата завершения.** 2026-10-04
- **Результат.** подсказки теперь явно включаются для копирования товара, настройки
  характеристик, действий редактирования/удаления в таблицах товаров и категорий и работы с фото
  в таблице товаров. Убраны подсказки с закрытия, очистки полей, календаря, сортировки и shell
  controls. Показ только после движения указателя; Escape, активация, прокрутка и
  размонтирование скрывают tooltip. Для доступности курсор может перейти с кнопки на сам
  tooltip; при уходе с обоих он скрывается. UI Design Guard accepted. Lint и build прошли;
  scoped Prettier прошёл. Целевые unit: 10/10, целевые E2E: 8/8. Полный unit suite: 90 passed и
  2 прежних failure в `authCard.test.ts` и `uiKitShowcase.test.ts`. Полный E2E: 259/303 passed;
  44 failures включали одну временную ошибку tooltip viewport-теста, которая прошла в целевом
  повторном прогоне; остальные 43 — прежние baseline и независимые сценарии. Полный
  `format:check` также находит 66 старых неформатированных файлов в `frontend/admin/.tmp`;
  изменённые файлы проверены отдельно.

### TASK-A091 — Текстовые палитры Admin на оттенке 500

- **Дата завершения.** 2026-10-04
- **Результат.** текст использует исходные значения существующих палитр `500` без новых tokens и
  переопределений цветов. Исправлено по явному указанию пользователя. Lint, build, scoped
  Prettier и `git diff --check` прошли. [Отчёт](../docs/TASK_A091_REPORT.md).

### TASK-A092 — Цвета кнопок и поверхности Admin без рамок

- **Дата завершения.** 2026-10-04
- **Результат.** danger использует `error-500`, сплошные disabled/loading кнопки — `gray-400`.
  UiAlert/UiNotification, внешние и внутренние панели без border. Lint, build, scoped Prettier и
  `git diff --check` прошли; 6 тестов уведомлений passed. UI Design Guard accepted.
  [Отчёт](../docs/TASK_A092_REPORT.md).

### TASK-A094 — Дополнительное информационное сообщение

- **Дата завершения.** 2026-10-04
- **Результат.** `UiAlert tone="additional"` использует `blue-light-50/500`, как дополнительный
  badge. Добавлен пример в UI-kit. Lint, build, scoped Prettier и diff check прошли; цвета и
  status/polite проверены в браузере. UI Design Guard accepted.
  [Отчёт](../docs/TASK_A094_REPORT.md).

### TASK-A095 — Все информационные блоки Admin в дополнительном стиле

- **Дата завершения.** 2026-10-04
- **Результат.** `UiAlert info/additional`, заметки диалогов и информационные уведомления
  используют `blue-light-50/500`. Lint, build, scoped Prettier, diff check и 6 тестов
  уведомлений прошли. UI Design Guard accepted. [Отчёт](../docs/TASK_A095_REPORT.md).

### TASK-A096 — Основной стиль информационного примера UI-kit

- **Дата завершения.** 2026-10-04
- **Результат.** явный `UiAlert tone="primary"` с `primary-50/500` применён только к примеру
  «Информационное сообщение.». Lint, build, scoped Prettier и diff check прошли. Цвета проверены
  в браузере; UI Design Guard accepted. [Отчёт](../docs/TASK_A096_REPORT.md).

### TASK-A097 — Hover кнопок и замена нейтрального ghost на surface

- **Дата завершения.** 2026-10-04
- **Результат.** surface/primary-ghost используют `primary-50`, danger-ghost — `error-50`, copy
  — `gray-100`. Все нейтральные ghost заменены на surface; лишние примеры удалены из UI-kit.
  Lint, build, scoped Prettier и diff check прошли. Hover-цвета подтверждены в браузере; UI
  Design Guard accepted. [Отчёт](../docs/TASK_A097_REPORT.md).

### TASK-A098 — Прозрачный фон нейтральных icon-кнопок

- **Дата завершения.** 2026-10-04
- **Результат.** `neutral-ghost` возвращает прозрачное default-состояние кнопкам закрытия
  уведомления и копирования товара; hover/focus-visible — gray-100, disabled — прозрачный с
  приглушённым текстом. Lint/build, scoped Prettier для UI-кода и UI-kit пройдены; UI Design
  Guard замечаний не нашёл. Отдельный headless-сеанс перенаправился на login, поэтому визуальная
  проверка в нём недоступна. [Отчёт](../docs/TASK_A098_REPORT.md).

### Голубой вариант бейджа Admin

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** `UiBadge` получил tone `additional` на основе `blue-light-50`/`blue-light-700`,
  добавленный в витрину и UI-kit; бейдж категории в таблице товаров использует новый тон. UI
  Design Guard accepted; lint/build, 91 unit, scoped format и diff-check passed.
  [Файлы и проверки](../docs/ADMIN_BADGE_ADDITIONAL_REPORT.md).

### Единый размер полей Admin

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** стандартные поля согласованы по минимальной высоте 36 px и ширине колонки; поле
  SKU приведено к стандарту, длинные значения в SKU/UiSelect обрезаются внутри поля, полный
  текст доступен; длинные подписи UiRadio не выходят за границы. Витрина и документация UI-kit
  учитывают 22 компонента. UI Design Guard accepted. Lint/build, 90 unit, форматирование и
  diff-check passed; полный E2E 267/294, замечания по baseline/исходным состояниям и ожиданиям
  API фото. [Отчёт и ограничения](../docs/ADMIN_CONTROL_SIZING_REPORT.md).

### Единый информационный footer модальных окон Admin

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** общая `UiDialogFooter` показывает пояснения синим `UiAlert` в подвале, включая
  активные вкладки редактора товара. UI Design Guard accepted; lint/build и форматирование
  затронутых Vue-файлов passed. Полный `format:check` выявил прежние нарушения форматирования в
  `frontend/admin/.tmp`. [Отчёт](../docs/ADMIN_DIALOG_INFORMATION_REPORT.md).

### Динамические счётчики фильтров товаров и устранение 429

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** четыре счётчика загружаются одним запросом, справочники категорий и брендов
  кешируются на странице, фильтры синхронно debounce-ятся. UI Design Guard accepted; Admin
  lint/format/build, 90 unit, 2 E2E, Pint и 5 Backend API/OpenAPI tests passed.
  [Отчёт](../docs/ADMIN_PRODUCT_FILTER_DYNAMIC_COUNTS_REPORT.md).
- **Исходный план и проверки.** Устранение 429 и динамические счётчики товаров от 2026-10-03:
  четыре счётчика объединены в один запрос; категории и бренды кешируются на странице, фильтры
  debounce-ятся. UI Design Guard accepted; Admin lint/format/build, 90 unit, 2 E2E, Pint и 5
  Backend API/OpenAPI tests passed.
  [Отчёт](../docs/ADMIN_PRODUCT_FILTER_DYNAMIC_COUNTS_REPORT.md).

### Кнопки управления

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** единый заметный hover и доступные подсказки во всей Admin-панели. Исправление
  адаптировано в запускаемую Seller-копию; localhost:5173 проверен, независимый UI Design Guard
  принял результат. Lint/source format/build, 89 unit, 281/286 полный macOS E2E (только пять
  прежних products baseline), 11 Linux action/baseline проверок.
  [Файлы и результаты](../docs/ADMIN_ACTION_FEEDBACK_REPORT.md).

### Уточнение кнопок управления

- **Дата завершения.** 2026-10-03
- **Тип.** Доработка
- **Результат.** copy остаётся внутри столбца, tooltip белые, все Pencil действия редактирования
  используют общий синий стиль. 89 unit, 8 профильных E2E, 282/287 полный macOS (те же пять
  products baseline), 15 Linux action/baseline; 7 эталонов на каждой платформе приняты
  независимым UI Design Guard. [Отчёт и файлы](../docs/ADMIN_ACTION_FEEDBACK_REPORT.md).

### TASK-A063 — Единый Seller-стиль обособленных панелей Admin

- **Дата завершения.** 2026-10-03
- **Результат.** Общие tokens и panel-классы применены к самостоятельным карточкам Admin и их
  вложенным поверхностям. UI Design Guard accepted; lint, build, scoped formatting и git diff
  --check прошли. Unit/E2E не запускались. [Отчёт и файлы](../docs/TASK_A063_REPORT.md).
- **Исходный план и проверки.** TASK-A063 Единый Seller-стиль обособленных панелей Admin,
  2026-10-03: общие tokens и классы карточек применены к самостоятельным панелям, сводкам,
  редакторам и dashboard. Lint/build/scoped format и ручной просмотр прошли; UI Design Guard
  accepted. Unit/E2E и отдельная проверка контрольных ширин не запускались.
  [Отчёт](../docs/TASK_A063_REPORT.md).

### TASK-A064 — Секционные карточки Admin по референсу Seller

- **Дата завершения.** 2026-10-03
- **Результат.** Общий `UiCard #header` применён к UI-kit, дашборду, товарам и основным секциям
  настроек/контента; белое тело растягивается на высоту строки. UI Design Guard accepted по
  статическому аудиту; lint, build, scoped format и diff check прошли. Unit/E2E и отдельные
  мобильные viewport проверки не запускались. [Отчёт](../docs/TASK_A064_REPORT.md).
- **Исходный план и проверки.** TASK-A064 Секционные карточки Admin по референсу Seller,
  2026-10-03: серые шапки и белые округлённые тела добавлены в основные самостоятельные панели
  UI-kit и рабочих экранов Admin; тело растягивается на высоту строки. Lint/build/scoped format
  и diff check прошли; UI Design Guard accepted по статическому аудиту. Unit/E2E и мобильные
  viewport проверки не запускались. [Отчёт](../docs/TASK_A064_REPORT.md).

### TASK-A065 — Модальные окна Admin с размытым фоном

- **Дата завершения.** 2026-10-03
- **Результат.** Общий `UiDialog` получил светлую backdrop-вуаль с blur, радиус 24 px,
  выразительную тень, круглое закрытие и согласованные края sticky footer. UI Design Guard
  accepted; ручной viewport review: 320, 640, 768, 1024, 1280 px. Lint, format и build прошли;
  unit/E2E не запускались. [Отчёт](../docs/TASK_A065_REPORT.md).
- **Исходный план и проверки.** TASK-A065 Модальные окна Admin с размытым фоном, 2026-10-03:
  общий `UiDialog` следует референсу владельца: blur заднего плана, светлый полупрозрачный
  overlay, мягкая белая карточка и круглая кнопка закрытия. UI Design Guard accepted; вручную
  просмотрены ширины 320–1280 px. Lint, format и build прошли; unit/E2E не запускались.
  [Результаты](../docs/TASK_A065_REPORT.md).

### Доработка товаров

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** «Добавить массово товары», «Цены и статусы» и «Объединить товары» перенесены в
  меню «Товары» и отдельные страницы вместо модальных окон. Сохранены import contracts,
  permissions и состояние при SPA-переходах. UI Design Guard accepted; lint/format/build, 69
  unit, полный macOS E2E 267/267; Linux imports/navigation 37/37 и product baseline 6/6.
  [Отчёт и изменённые файлы](../docs/ADMIN_PRODUCT_IMPORT_PAGES_REPORT.md).

### Доработка фильтров товаров

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** скрыты лейблы поиска/категории/бренда; активность и распродажа представлены
  общим сегментированным переключателем в Seller UI. Сохранены фильтрация, сброс и доступность.
  UI Design Guard accepted; lint/format исходников/build, 69 unit и полный strict E2E 268/268
  каждой macOS/Linux.
  [Отчёт и изменённые файлы](../docs/ADMIN_PRODUCT_FILTER_REFINEMENT_REPORT.md).

### Продолжение фильтров товаров

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** скрыты заголовки сегментов, белая активная кнопка сброса с голубым hover,
  четыре бейджа количества по текущему поиску/категории/бренду. Независимый UI Design Guard
  accepted; lint/format исходников/build, 73 unit, полный strict E2E 270/270 на macOS и Linux.
  [Отчёт и изменённые файлы](../docs/ADMIN_PRODUCT_FILTER_COUNTS_REPORT.md).

### Уточнение кнопки «Сбросить»

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** удалён border у surface-варианта. Тесты и сборка после этой правки не
  запускались по указанию владельца.
  [Изменённые файлы и ограничения проверки](../docs/ADMIN_PRODUCT_FILTER_COUNTS_REPORT.md).

### Компактная шапка

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** удалена подпись текущего раздела рядом с «Меню», восстановлен общий отступ
  layout 16/24 px. Ручной просмотр текущей страницы и независимое ревью кода/снимка пройдены;
  тесты и сборка не запускались по указанию владельца.
  [Отчёт и файлы](../docs/ADMIN_COMPACT_HEADER_SPACING_REPORT.md).

### Отступы фильтров товаров

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** заголовок/фильтры и фильтры/таблица приведены к одинаковым 24 px. Ручной
  просмотр и независимое ревью пройдены; тесты и сборка не запускались по указанию владельца.
  [Отчёт и файлы](../docs/ADMIN_COMPACT_HEADER_SPACING_REPORT.md).

### Прокрутка товаров

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** единый вертикальный scroll страницы, заголовки закрепляются под меню после
  достижения его нижней границы; горизонтальная прокрутка и действия сохранены. UI Design Guard
  accepted; build/lint/source format, 73 unit, 4 профильных E2E passed. Полный macOS E2E:
  266/271, пять несовпадений прежних product visual baseline.
  [Отчёт, проверки и файлы](../docs/ADMIN_PRODUCT_PAGE_SCROLL_REPORT.md).

### Шапка при прокрутке

- **Дата завершения.** 2026-10-02
- **Тип.** Доработка
- **Результат.** меню перемещается между логотипом и иконками; высота уменьшается 109 → 65 px,
  таблица следует новой границе, положение документа сохраняется. UI Design Guard accepted;
  build/lint/source format, 73 unit, 27 профильных E2E passed. Итоговый полный macOS E2E
  268/273: только пять прежних product baseline mismatch. Исправлено прямое подключение
  navigation CSS для dev/HMR; одна строка подтверждена на открытой странице и повторным
  независимым ревью. [Отчёт и файлы](../docs/ADMIN_SCROLL_HEADER_REPORT.md).

## Проверки Windows и эксплуатация

### Windows follow-up, пункты 1/3/6

- **Дата завершения.** 2026-10-14
- **Тип.** Доработка
- **Результат.** XLSX ресурсы закрываются без forced GC, GuestCart time фиксирован; backend
  403/403 дважды. Preview matrix 24/24, Admin полный E2E 523/523 и native regression 17/17,
  Client 15/15 + 2/2; UI Design Guard и backend review approved. Cold bootstrap отделён от HTTP
  health, dist изолирован; readiness102.9s, real browser smoke1/1, clean/stale dependency
  harness PASS, owned resources0. LF/format/repository hygiene PASS. Совместимые npm обновления
  применены: Admin audit0, Client11high unpatched — оставшаяся часть пункта5 открыта.
  [Отчёт, файлы и ограничения](../docs/WINDOWS_FIXES_2026-10-14.md).

### Бэкап тестовых баз перед очисткой Docker

- **Дата завершения.** 2026-10-13
- **Тип.** Доработка
- **Результат.** пять PostgreSQL custom-format дампов сохранены вне репозитория вместе с
  инструкцией и скриптом восстановления. Все пять баз восстановлены в изолированном PostgreSQL,
  сверены 470 таблиц и SHA-256 архивов; рабочие данные не менялись.
  [Результат проверки](../docs/DATABASE_BACKUP_2026-10-13.md).

### Утверждённые macOS-цвета на Windows

- **Дата завершения.** 2026-10-13
- **Тип.** Доработка
- **Результат.** production palette/CSS сохранены; 99 цветов закреплены независимым контрактом,
  новые цветовые отклонения блокируют тесты. Windows unit 125/125, palette/baseline 230/230;
  полный E2E 521/523, последние два test timing failures закрыты повтором 10/10 (513 остальных
  PASS в полном прогоне). Linux полный 514/516, исправленные группы 59/59;
  lint/build/typecheck/scoped format PASS. UI Design Guard принял 70 Windows и 66 Linux PNG,
  Darwin PNG не менялись. Добавлен Windows CI gate.
  [Отчёт и ограничения](../docs/ADMIN_WINDOWS_PALETTE_REPORT.md).

### Проверка ранее непройденных Windows-тестов

- **Дата завершения.** 2026-10-13
- **Тип.** Доработка
- **Результат.** Admin unit 114 PASS / 5 FAIL, E2E 224 PASS / 126 FAIL; Client E2E 15/15 и dev
  2/2, повтор real Nuxt preview 3/3 PASS. Native backend: 393 PASS / 6 XLSX errors в каждом из
  двух прогонов. Docker PostgreSQL integration 22/22, feature 318/318, Redis 1/1, full-stack 1/1
  и dependency bootstrap PASS. Проверка завершена; исправления и обновление baseline не
  выполнялись. [Полный отчёт и ограничения](../docs/WINDOWS_VERIFICATION_2026-10-13.md).
