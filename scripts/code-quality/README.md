# Дифференциальная проверка качества

Команды установки, выбора Git-базы, правила и ограничения описаны в
[CI.md](../../docs/CI.md#дифференциальный-контроль-качества).
Пороги и порядок разбора сигналов принадлежат
[регламенту ревью](../../docs/CODE_QUALITY_REVIEW.md).

Пакет независим от сборок приложений. TypeScript Compiler API разбирает функции
и явные зависимости, Vue compiler-sfc выделяет блоки, jscpd ищет копии.
PHP adapter использует действующий Laravel ArchitectureGuard и установленный
`backend/vendor`; исходники базовой ревизии только разбираются и не исполняются.

Версии TypeScript и Vue compiler зафиксированы по используемым приложениям;
обновление tooling требует повторить fixtures. API jscpd 4.0.8 загружается через
CommonJS: его ESM entrypoint содержит несовместимый с Node импорт `colors/safe`.
Используются документированный `detectClones` и его стандартный mild mode.

Источники API: [TypeScript Compiler API](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API),
[Vue compiler-sfc](https://github.com/vuejs/core/tree/v3.5.41/packages/compiler-sfc),
[jscpd API](https://github.com/kucherenko/jscpd/tree/87a118f80343288c0099a4e3e47ccd875476bf6c/apps/jscpd#api).
