# Переменные окружения и секреты

## Правила

- Реальные `.env`-файлы не попадают в Git и не передаются в обычные логи, задачи или скриншоты.
- В репозитории хранятся только `.env.example` с безопасными шаблонными значениями.
- Для разработки допустимы отдельные локальные пароли. Их нельзя использовать в test, staging или production.
- Секреты production хранятся только в защищённом secret storage выбранной CI/CD-платформы или хостинга; они не записываются в Docker Compose, исходный код или документацию.
- Значения с префиксами `VITE_` и `NUXT_PUBLIC_` попадают в браузер. В них запрещены пароли, токены, ключи и PII.

## Локальная настройка

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/admin/.env.example frontend/admin/.env
Copy-Item frontend/client/.env.example frontend/client/.env
Set-Location backend
php artisan key:generate
Set-Location ..
```

После этого для Docker development-окружения используйте `docker compose up --build` из корня репозитория.

При запуске backend автоматически выполняется `php artisan storage:link`,
создающий ссылку `public/storage` на `storage/app/public` внутри Laravel runtime.
Через неё браузер получает
публичные фото товаров и медиатеки по URL `/storage/...`; приватный диск не
публикуется. Созданная в Docker ссылка указывает на путь внутри контейнера.
Для уже запущенного окружения с отсутствующей ссылкой выполните:

```sh
docker compose exec backend php artisan storage:link
```

При запуске без Docker после настройки Laravel также выполните
`php artisan storage:link` из `backend/`. Ссылку создают в том runtime, где
работает web server. В production web server
должен раздавать публичный каталог Laravel (включая эту ссылку) или настроенный
public storage origin. Создание ссылки не меняет файлы и записи БД.

Изолированный smoke реальной Redis queue запускается отдельно и не использует development data:

```sh
docker compose -p agatceramic-queue-test --env-file .env.example \
  --profile queue-integration run --rm queue-integration
docker compose -p agatceramic-queue-test --env-file .env.example \
  --profile queue-integration down --volumes
```

Profile создаёт эфемерные PostgreSQL `agatceramic_queue_test` и Redis database `14` без внешних
портов. Fail-closed guards проверяют точные database/host/prefix до reset; `down` не удаляет
development volumes. Отдельный project name нельзя убирать: он не позволяет test cleanup
останавливать development-контейнеры.

Full-stack smoke Admin запускается в другом изолированном profile:

```sh
docker compose -p agatceramic-admin-smoke-test --env-file .env.example \
  --profile admin-smoke run --rm admin-smoke-e2e
docker compose -p agatceramic-admin-smoke-test --env-file .env.example \
  --profile admin-smoke down --volumes
```

Он использует только `agatceramic_admin_smoke_test`, эфемерный Redis и временный state volume.
Credentials создаются во время запуска и хранятся с mode `0600` только в state volume;
синтетические PII остаются в PostgreSQL tmpfs. Они не попадают в репозиторий/логи и удаляются при
cleanup. Обязательный отдельный project name защищает development containers и data volumes.

## Нативный PHP CLI на macOS

Для нативных команд Backend используйте PHP 8.3, как в Docker и CI.
Поддержку версии определяет весь `composer.lock`: одного требования `php: ^8.3`
из manifest недостаточно. Например, закреплённый `nette/schema` 1.3.6
поддерживает PHP 8.1–8.5, поэтому PHP 8.6 отклоняется при install.

Установите [Homebrew php@8.3](https://formulae.brew.sh/formula/php@8.3)
и выберите его в текущем терминале перед запуском Composer и `vendor/bin/*`:

```sh
brew install php@8.3
export PATH="$(brew --prefix php@8.3)/bin:$PATH"
php --version
composer --version
```

Обе команды должны показывать PHP 8.3. Выбор через `PATH` действует только
в текущем терминале; повторяйте его в новой сессии. Homebrew устанавливает
эту формулу отдельно от основного `php`; менять глобальные ссылки или запускать
PHP-FPM для CLI-проверок не требуется. Нужен также поддерживаемый Composer
с [официальной страницы загрузки](https://getcomposer.org/download/).

Из корня репозитория синхронизируйте нативный `backend/vendor`:

```sh
cd backend
composer check-platform-reqs --lock
composer install --no-interaction --prefer-dist --no-progress
composer check-platform-reqs
composer validate --strict
composer audit --locked
composer install --dry-run --no-interaction --no-progress
git diff --exit-code -- composer.json composer.lock
```

[`composer install`](https://getcomposer.org/doc/03-cli.md#install-i) использует
точные версии и references из существующего lock-файла, включая dev-зависимости;
последний dry-run должен сообщить, что устанавливать, обновлять или удалять нечего.
Если проверка платформы не проходит, установите требуемый runtime или расширение:
не обходите её через `--ignore-platform-reqs` или подмену `config.platform`.
Для синхронизации не нужен `composer update`, manifest и lock должны остаться прежними.

После install выполните нативные проверки из `backend/`:

```sh
vendor/bin/pint --test
composer analyse
composer architecture
php -d memory_limit=512M vendor/bin/phpunit --no-progress
```

PHPUnit использует `phpunit.xml` с SQLite `:memory:` и проверкой безопасности
тестового окружения; лимит памяти применяется только к этому процессу.
Конфигурации PostgreSQL и реальной очереди проверяются отдельно по [CI](CI.md).
Нативный `backend/vendor` и Docker volume `backend_vendor` независимы:
host install не синхронизирует контейнерный volume. Порядок его обновления — ниже.

## Lock-aware bootstrap зависимостей Compose

`backend`, `queue` и `scheduler` используют общий named volume `backend_vendor`; Admin и Client
используют отдельные `admin_node_modules` и `client_node_modules`. Перед запуском application
process каждый сервис сравнивает сохранённый в своём dependency volume fingerprint с текущими
`composer.json`/`composer.lock` либо `package.json`/`package-lock.json`, архитектурой контейнера и
версией package manager/runtime. Fingerprint записывается атомарно только после успешного
`composer install` или `npm ci`.

Composer для всех backend-сервисов закреплён в
[`Dockerfile`](../infrastructure/docker/backend/Dockerfile). При обновлении зависимостей
используйте поддерживаемый Composer с [официальной страницы загрузки](https://getcomposer.org/download/)
и проверяйте `composer audit --locked` без исключений. Обновляйте Larastan/PHPStan
согласованно с Laravel: новые типы framework могут требовать совместимого анализатора.
После изменения версии Composer также пересоберите образы и перезапустите связанные
сервисы через `docker compose up --build`; fingerprint учитывает версию Composer.

Lock-файлы также входят в Docker image как rebuild inputs. Поэтому обычная команда
`docker compose up --build` после изменения lock-файла создаёт новый image, пересоздаёт связанные
контейнеры и синхронизирует сохранённые dependency volumes до запуска Laravel, queue worker,
scheduler, Vite или Nuxt. Одновременный bootstrap трёх backend-процессов сериализуется через
file lock. Если установка завершается ошибкой или входные файлы меняются во время установки,
fingerprint не публикуется, application process не запускается, а следующий запуск повторяет
установку.

При повреждении dependency volume без изменения lock-файла выполните принудительное
восстановление. Эти команды не удаляют `postgres_data`, `redis_data` и другие рабочие данные:

```bash
docker compose run --rm --no-deps -e DEPENDENCY_BOOTSTRAP_FORCE=1 backend \
  install-locked-dependencies composer /var/www/backend
docker compose run --rm --no-deps -e DEPENDENCY_BOOTSTRAP_FORCE=1 admin \
  install-locked-dependencies npm /app
docker compose run --rm --no-deps -e DEPENDENCY_BOOTSTRAP_FORCE=1 client \
  install-locked-dependencies npm /app
docker compose up --build --force-recreate
```

Удалять все Compose volumes через `docker compose down --volumes` для такого recovery нельзя:
вместе с dependency caches эта команда удалит локальные PostgreSQL и Redis data volumes.

### Обновление локальных PHP-контейнеров

Чтобы применить текущий backend Dockerfile к уже работающему окружению, выполните
из корня репозитория:

```sh
docker compose build backend queue scheduler
docker compose up -d --no-deps --wait --wait-timeout 60 --timeout 120 backend queue scheduler
```

Перед запуском проверьте, что PostgreSQL и Redis работают (`docker compose ps`).
`--no-deps` ограничивает операцию тремя PHP-сервисами. Compose пересоздаёт их при
изменении образа или конфигурации с сохранением подключённых volumes; срок
корректного завершения процессов — 120 секунд.
[Поведение `docker compose up`](https://docs.docker.com/reference/cli/docker/compose/up/).
Bootstrap синхронизирует общий `backend_vendor` по существующему lock-файлу.

В каждом из сервисов `backend`, `queue`, `scheduler` проверьте версию Composer,
strict validate и locked audit (замените `backend` именем сервиса):

```sh
docker compose exec -T backend composer --version
docker compose exec -T backend composer validate --strict
docker compose exec -T backend composer audit --locked
```

Версия должна совпадать с закреплённой в Dockerfile. После запуска проверьте
`GET http://localhost:8000/up` (при другом `BACKEND_PORT` замените порт) и процессы
через `docker compose top backend queue scheduler`: worker должен исполнять
`queue:work`, scheduler — `schedule:work`. `--wait` без healthcheck подтверждает
только запуск контейнера, поэтому HTTP-проверка выполняется отдельно.

### Полный SQLite suite Backend

Для полного локального suite используйте два последовательных запуска
с лимитом 512 МБ только у тестового PHP-процесса. Команды, проверка пика памяти
и сопоставление с CI приведены в
[порядке локальной проверки Backend](CI.md#полный-sqlite-suite-backend-в-локальном-docker).
Общий лимит PHP в локальных сервисах остаётся 128 МБ; настройки HTTP и worker
для тестов менять не требуется.

## Ответственность файлов

| Файл                    | Назначение                                                  |
| ----------------------- | ----------------------------------------------------------- |
| `/.env`                 | Порты и локальные PostgreSQL credentials для Docker Compose |
| `/backend/.env`         | Настройки Laravel и `APP_KEY`                               |
| `/frontend/admin/.env`  | Публичный URL API для Admin SPA                             |
| `/frontend/client/.env` | Публичный URL API для Nuxt storefront                       |

Laravel использует PostgreSQL как базу данных по умолчанию. В Docker Compose параметры `DB_*` формируются из PostgreSQL credentials корневого `.env`, а `DB_HOST` равен `postgres`. При запуске Laravel вне Docker укажите доступ к PostgreSQL в `backend/.env`.

The Docker backend starts Laravel's development server with `--no-reload` so all Compose
environment variables, including the PostgreSQL connection settings, are inherited by the
server process. Restart the backend service after changing its environment values.

## Локальная модель для SEO-черновиков

Admin использует локальный сервер модели с OpenAI-совместимым методом
`POST /v1/chat/completions` и поддержкой JSON mode
(`response_format.type=json_object`). Подготовьте текстовую модель для русскоязычных
метаданных. Для Ollama используйте установленную локальную модель.
[Протокол Ollama](https://docs.ollama.com/api/openai-compatibility).

В `backend/.env` задайте URL сервера, доступный из Laravel, и точное имя
установленной модели. Пример для локального сервера Ollama на хосте Docker Desktop:

```dotenv
SEO_AI_ENABLED=true
SEO_AI_BASE_URL=http://host.docker.internal:11434/v1
SEO_AI_MODEL=имя_установленной_модели
SEO_AI_TIMEOUT_SECONDS=30
```

Для Laravel вне Docker на той же машине используйте `http://127.0.0.1:11434/v1`.
Если Ollama на хосте недоступна из контейнера, проверьте доступность порта из
backend и задайте `OLLAMA_HOST` на интерфейсе, доступном контейнеру. Для работы
Ollama в локальном режиме задайте `OLLAMA_NO_CLOUD=1` и перезапустите Ollama.
[Настройки сервера Ollama](https://docs.ollama.com/faq).

Для другого сервера в локальной сети укажите его внутренний URL с API-префиксом,
без `/chat/completions`, credentials, query и fragment. При необходимости задайте
`SEO_AI_API_KEY` на стороне backend для Bearer-аутентификации. Время ожидания
ограничено 5–60 секундами. Если конфигурация Laravel кэшируется, пересоберите кэш
после изменения переменных. Для Docker development выполните
`docker compose restart backend`.

Функция выключена по умолчанию. При включении Laravel передаёт тип и название
записи, а также доступные названия категории, бренда, коллекции или родителя
категории. Адрес модели и ключ остаются на сервере. Локальное выполнение
определяют адрес и конфигурация выбранного сервера модели.

## Admin SPA authentication

`SANCTUM_STATEFUL_DOMAINS` is the explicit comma-separated allowlist of first-party SPA
origins, including their ports. `CORS_ALLOWED_ORIGINS` is the matching comma-separated CORS
allowlist. Both must include the deployed Admin SPA origin and the first-party Nuxt
origin used by the protected saved-draft preview; wildcard origins are not compatible
with credentialed cookie requests. For HTTPS deployments set
`SESSION_SECURE_COOKIE=true`.

`ADMIN_APP_URL` is the absolute Admin SPA origin used in password-reset emails. It must be the
deployed HTTPS Admin SPA URL in non-local environments; links target `/reset-password` on that
origin and must never point at the Laravel API host.

### Local saved-draft preview: CORS and 401

An existing `backend/.env` overrides the defaults in `config/cors.php` and
`config/sanctum.php`; updating `.env.example` does not update that local file.
With Admin on `http://localhost:5173` and Nuxt on `http://localhost:3000`,
`CORS_ALLOWED_ORIGINS` must contain both absolute origins and
`SANCTUM_STATEFUL_DOMAINS` both `localhost:5173` and `localhost:3000`.
Keep other explicitly required entries. `localhost` and `127.0.0.1` are different
cookie hosts; use the same host consistently across Admin/Nuxt/API.

If Nuxt reports a CORS header for `localhost:5173` and a preview `401`, inspect
both active allowlists. Add only the intended first-party origin, clear a cached
Laravel configuration if present, and run `docker compose restart backend` to
apply `.env` changes to the development server started with `--no-reload`.
Refresh the embedded preview while signed into Admin. CORS alone does not grant
access: anonymous requests must still receive `401`, and missing permissions `403`.

## Initial Super Admin

The first staff account is created only from the backend CLI, never through a public route:

```sh
php artisan admin:bootstrap --email=admin@example.test
```

The command asks for the password through a hidden prompt, seeds the baseline roles and
permissions, assigns the `super-admin` role, and records `admin.bootstrap` in the audit trail.
It refuses to run when any staff account already exists. In production it additionally requires
the explicit `--force` option. Do not pass a password with `--password` except for an isolated
local development environment, because command-line arguments can be visible to other local
processes.

## Emergency authentication invalidation

После подтверждённой утечки administrative database state оператор из backend runtime выполняет:

```sh
php artisan security:invalidate-compromised-admin-auth --force
```

Команда атомарно заменяет password hashes всех администраторов случайными неизвестными значениями,
очищает database sessions/password reset tokens и remember tokens и пишет только агрегированные
счётчики в audit log. Она намеренно лишает все аккаунты доступа. После containment каждый
администратор задаёт уникальный новый пароль через штатный reset flow с защищённым mail transport;
пароли нельзя передавать через CLI options, task evidence или application logs.

Основные тесты Laravel изолированно работают с SQLite `:memory:` для быстрого feedback. CI
дополнительно прогоняет полный feature suite на отдельной базе `agatceramic_feature_test` и
специализированные integration tests на `agatceramic_test` в PostgreSQL 17, включая реальные
конкурентные транзакции в независимых PHP-процессах. Обе PostgreSQL test database разрешены только
при `APP_ENV=testing`, `CI=true`, пустом `DB_URL` и отсутствии cached config; destructive-команды
предварительно проверяются `backend/scripts/assert-safe-postgres-test-environment.php`.

Тот же fail-closed guard разрешает `agatceramic_admin_smoke_test` только на внутреннем host
`admin-smoke-postgres`; full-stack profile также требует `APP_ENV=testing`, `CI=true`, пустой
`DB_URL` и отсутствие cached config до `migrate:fresh`.

Production queue использует отдельное Redis-подключение/database. Реальная доставка import,
storage cleanup и order confirmation jobs отдельному worker проверяется изолированным
`queue-integration` profile; короткий retry backoff применяется только в этом test profile.
