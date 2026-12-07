# TASK-A102 — План перехода гостевой корзины

Согласованный подход — два этапа в `/api/v1`. Проект контракта, условия выпуска
и сценарии описаны в [спецификации](../specs/2026-12-07-guest-cart-read-create-design.md).

## Совместимый выпуск

- [x] В `GuestCartTest` закрепить прежний GET, создание через POST и GET без
  записи при выключенном переходном режиме. В `OrderCreationTest` проверить
  создание корзины, добавление, оформление и повтор через публичные операции.
- [x] Разделить создание и поиск в `GuestCartService`. Добавить POST в публичные
  маршруты и явный переключатель `CART_LEGACY_GET_CREATES` со значением `true`
  по умолчанию. При `false` запрос без токена получает `404`.
- [x] В Nuxt отделить чтение сохранённого токена от создания при первом
  добавлении. Обновить Playwright-проверки пустого состояния, создания,
  восстановления, ошибок и повтора checkout.
- [x] Обновить OpenAPI, API, журнал версий и порядок выпуска. Прогнать
  Laravel, Nuxt, Playwright и проверки совместимости OpenAPI.

## Переключение выпуска

- [ ] Развернуть API с поддержкой обоих потоков на всех узлах, затем витрину.
- [ ] Проверить старую и новую сборки витрины на переходном API, заголовки
  и счётчик запросов на действующем прокси. Согласовать срок поддержки
  старых клиентов и критерий переключения.
- [ ] После согласования выпустить major-редакцию OpenAPI, переключить API
  и проверить GET без токена, оформление и откат к режиму совместимости.

## Изменённые файлы

- Backend. `backend/.env.example`, `config/cart.php`, `bootstrap/app.php`,
  `routes/api/v1/public.php`, `app/Http/Controllers/Api/V1/CartController.php`,
  `app/Http/Requests/Api/V1/ResolveCartRequest.php`, `app/Services/GuestCartService.php`.
- Backend-тесты. `tests/Concerns/CreatesGuestCarts.php`,
  `tests/Feature/Api/GuestCartTest.php`, `tests/Feature/Api/OrderCreationTest.php`,
  `tests/Integration/PostgresGuestCartLifecycleTest.php`.
- Витрина. В `frontend/client` изменены `app/features/cart/composables/useCart.ts`,
  `app/features/cart/services/cart.ts`, `e2e/fixtures/cart-api.mjs`,
  `e2e/cart.spec.ts`, `e2e/checkout.spec.ts`, `e2e/product-pages.spec.ts` и
  `e2e/catalog-card-standard.spec.ts`.
- Документация. В `docs` обновлены `API.md`, `openapi.json`,
  `OPENAPI_MIGRATION_PLAN.md`, `DATABASE.md`, `CLIENT_UI_KIT.md` и ссылка на задачу
  в `CLIENT_2026-12-03_AUDIT.md`. Добавлены этот план и спецификация, обновлены
  журналы `tasks/TODO.md` и `tasks/IN_PROGRESS.md`.
