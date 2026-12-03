# Development environment

Docker Compose starts the local Laravel API, queue worker, scheduler, Vue Admin,
Nuxt Client, PostgreSQL, and Redis.

## Requirements

- Docker Desktop running with Linux containers;
- Docker Compose v2+.

Shell scripts are checked out with LF line endings on Windows so Docker can run them.

## Start

Run the commands from the repository root.

```powershell
Copy-Item .env.example .env
docker compose up --build
```

## Services

| Service | URL / port |
| --- | --- |
| Laravel API | `http://localhost:8000` |
| Vue Admin | `http://localhost:5173` |
| Nuxt Client | `http://localhost:3000` |
| PostgreSQL | `localhost:5432` |
| Redis | `localhost:6379` |

The `queue` and `scheduler` services are background Laravel processes. Their
operation is documented in [`docs/QUEUE.md`](../docs/QUEUE.md).

The Admin development container mounts `/app/.tmp` as an empty temporary
filesystem. Accumulated host QA artifacts in `frontend/admin/.tmp` otherwise
can stall Vite on Windows bind mounts even after it reports that it is ready.
Host artifacts remain intact; files created in this container directory are
temporary and are discarded when the container stops.

Stop containers with `docker compose down`. Add `--volumes` only when local database and cache data may be discarded.

## Dependency volumes and configuration

Dependency volumes are synchronized with Composer/npm lock files before an application process
starts. A lock-file change is also a Docker image rebuild input, so `docker compose up --build`
refreshes stale volumes automatically. For recovery from manual dependency-volume corruption
without deleting PostgreSQL or Redis data, use the forced bootstrap commands in
[`docs/ENVIRONMENT.md`](../docs/ENVIRONMENT.md#lock-aware-bootstrap-зависимостей-compose).

The Compose configuration does not contain database credentials: copy the root `.env.example` to `.env` before starting. See [`docs/ENVIRONMENT.md`](../docs/ENVIRONMENT.md) for the complete local setup and secret-management rules. Laravel's use of PostgreSQL and Redis is configured in TASK-010 and TASK-011 respectively.
