# AgatCeramic Backend

Обязательные правила архитектуры, Laravel-конвенций и читаемости для любых изменений
в этой папке: [`AGENTS.md`](AGENTS.md).

Laravel 13 предоставляет общий API для публичной витрины и административной SPA.

## Локальный запуск

```powershell
composer install
copy .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve
```

Команды проверок:

```powershell
composer test
vendor/bin/pint --test
composer architecture
composer analyse
```

`composer architecture` блокирует обратные зависимости между HTTP, application, data/query,
integration и API presentation слоями, а также DB/model mutations, service locator и глобальные
`request()`/`auth()` helpers в Controllers. Та же команда печатает неблокирующий review-отчёт по
размеру классов/методов и cyclomatic complexity; правила и временный debt allowlist описаны в
[`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).

## Базы данных и тесты

Основная СУБД — PostgreSQL. При запуске без Docker задайте `DB_*` в `backend/.env`.
Docker Compose использует параметры из корневого `.env` и подключается к службе `postgres`.

`composer test` запускает быстрый набор на SQLite в памяти. CI дополнительно применяет
миграции и запускает весь набор Feature на PostgreSQL 17. Отдельные интеграционные тесты
проверяют ограничения PostgreSQL и конкурентные операции через независимые процессы и
соединения. Конфигурации и базы описаны в [CI](../docs/CI.md#наборы-тестов-backend).

Для локального запуска обоих PostgreSQL-наборов подготовьте выделенные базы
`agatceramic_test` и `agatceramic_feature_test`. Команда требует `pdo_pgsql`,
проверяет имена баз и пересоздаёт их схемы после явного подтверждения через флаг:

```powershell
.\scripts\run-postgres-integration.ps1 -IUnderstandThisDestroysCiTestDatabase -Password '<test-db-password>'
```

Скрипт предназначен для изолированных тестовых баз на `localhost`.

## API, кеш и аутентификация

В `.env.example` и Docker Compose задан `CACHE_STORE=redis`. Без `CACHE_STORE` применяется
`database` из `config/cache.php`. Точка входа API — `GET /api/v1`. Публичные и административные
маршруты описаны отдельно в `routes/api/v1/public.php` и `routes/api/v1/admin.php`.

Admin использует cookie-сессии Sanctum. SPA сначала запрашивает `GET /sanctum/csrf-cookie`
с `credentials`, затем передаёт cookies и XSRF-токен при обращении к
`/api/v1/admin/auth/*`. Настройка фоновых задач описана в [QUEUE](../docs/QUEUE.md).
