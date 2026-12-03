# Backend

Laravel предоставляет общее API и бизнес-логику для Admin и Client.

## Документация

- [Архитектура и границы слоёв](ARCHITECTURE.md)
- [Спецификация OpenAPI](openapi.json) и [руководство по API](API.md)
- [Модель данных](DATABASE.md)
- [Окружение и эксплуатация](OPERATIONS.md)
- [Локальный запуск и команды Backend](../backend/README.md)

## Правила разработки

Обязательный локальный стандарт разработки закреплён в
[`backend/AGENTS.md`](../backend/AGENTS.md). Он применяется вместе с корневым
`AGENTS.md` и определяет границы слоёв, dependency injection, читаемость, тестирование
и Definition of Done.
