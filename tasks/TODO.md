# Запланированные задачи

<a id="todo"></a>

Активная работа указана в [IN_PROGRESS.md](IN_PROGRESS.md). Результаты собраны в
[DONE.md](DONE.md). Подробная история доступна в Git, архитектурных решениях, основной
документации и отчётах аудита.

## Phase 11 — Production

### TASK-140 — Production Docker

- **Статус.** Запланирована

### TASK-141 — CI/CD

- **Статус.** Запланирована

### TASK-142 — Резервное копирование

- **Статус.** Запланирована

### TASK-143 — Мониторинг

- **Статус.** Запланирована

### TASK-144 — Security hardening

- **Статус.** Запланирована

### TASK-145 — Production deployment

- **Статус.** Запланирована
- **Условия запуска.**

  - До включения checkout/обращений заполнить реквизиты оператора и operational approval block
    ADR-014, опубликовать актуальные юридические документы и подтвердить processors/provider
    retention, backup/KMS, primary storage location и records schedule.
  - Только после pre-production проверки задавать `PII_RETENTION_POLICY_STATUS=accepted`; apply
    дополнительно требует `PII_RETENTION_APPLY_ENABLED=true`, выбранный disposition и versioned
    key.
