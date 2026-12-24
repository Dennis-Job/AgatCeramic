<?php

namespace App\Support;

use App\Enums\ContactRequestStatus;

class AuditEventPresenter
{
    private const METADATA_FIELDS = [
        'fields', 'import_id', 'operation', 'total', 'processed', 'created', 'updated', 'replaced', 'failed',
        'automatic', 'trigger_image_id', 'trigger_product_id', 'source_product_id', 'synchronized', 'payment_amount',
    ];

    /** @param array<string, mixed> $identity */
    public static function summary(string $action, array $identity, ?string $type, mixed $id): string
    {
        $label = AuditLabels::ACTIONS[$action] ?? $action;
        $object = isset($identity['name']) ? self::value($identity['name']) : ($type ? $type.' #'.self::value($id) : '');
        if (isset($identity['sku'])) {
            $object = 'SKU '.self::value($identity['sku']).($object ? ' · '.$object : '');
        }

        return $label.($object ? ': '.$object : '');
    }

    /**
     * @param  array<array-key, mixed>  $metadata
     * @return list<array{label: string, value: string}>
     */
    public static function details(array $metadata, string $action = ''): array
    {
        return [
            ...self::stateDetails($metadata, 'values'),
            ...self::stateDetails($metadata, 'changes'),
            ...self::statusDetails($metadata, $action),
            ...self::fieldTransitionDetails($metadata, 'payment_status', 'Статус оплаты', 'payment_status'),
            ...self::fieldTransitionDetails($metadata, 'assignee_id', 'Ответственный (ID)'),
            ...self::metadataDetails($metadata),
        ];
    }

    /**
     * @param  array<array-key, mixed>  $metadata
     * @return list<array{label: string, value: string}>
     */
    private static function stateDetails(array $metadata, string $section): array
    {
        $details = [];
        $values = $metadata[$section] ?? [];
        if (! is_array($values)) {
            return [];
        }

        foreach ($values as $field => $value) {
            $formatted = $section === 'changes' && is_array($value)
                ? self::transition($value['before'] ?? null, $value['after'] ?? null, (string) $field)
                : self::value($value, (string) $field);
            if ($formatted !== '—') {
                $details[] = ['label' => AuditLabels::FIELDS[$field] ?? (string) $field, 'value' => $formatted];
            }
        }

        return $details;
    }

    /**
     * @param  array<array-key, mixed>  $metadata
     * @return list<array{label: string, value: string}>
     */
    private static function statusDetails(array $metadata, string $action): array
    {
        if (! array_key_exists('from_status', $metadata) && ! array_key_exists('to_status', $metadata)) {
            return [];
        }

        $contact = $action === 'contact.status-changed';

        return [[
            'label' => $contact ? 'Статус обращения' : 'Статус заказа',
            'value' => self::transition(
                $metadata['from_status_label'] ?? $metadata['from_status'] ?? null,
                $metadata['to_status_label'] ?? $metadata['to_status'] ?? null,
                $contact ? 'contact_status' : 'status',
            ),
        ]];
    }

    /**
     * @param  array<array-key, mixed>  $metadata
     * @return list<array{label: string, value: string}>
     */
    private static function fieldTransitionDetails(array $metadata, string $key, string $label, string $field = ''): array
    {
        $from = 'from_'.$key;
        $to = 'to_'.$key;
        if (! array_key_exists($from, $metadata) && ! array_key_exists($to, $metadata)) {
            return [];
        }

        return [['label' => $label, 'value' => self::transition($metadata[$from] ?? null, $metadata[$to] ?? null, $field)]];
    }

    /**
     * @param  array<array-key, mixed>  $metadata
     * @return list<array{label: string, value: string}>
     */
    private static function metadataDetails(array $metadata): array
    {
        $details = [];
        foreach (self::METADATA_FIELDS as $field) {
            if (array_key_exists($field, $metadata) && $metadata[$field] !== []) {
                $details[] = ['label' => AuditLabels::FIELDS[$field], 'value' => self::value($metadata[$field], $field)];
            }
        }

        return $details;
    }

    private static function transition(mixed $before, mixed $after, string $field = ''): string
    {
        return self::value($before, $field).' → '.self::value($after, $field);
    }

    private static function value(mixed $value, string $field = ''): string
    {
        if ($value === null || $value === '' || $value === []) {
            return '—';
        }
        if (is_bool($value)) {
            return $value ? 'Да' : 'Нет';
        }
        if (is_array($value)) {
            return self::arrayValue($value, $field);
        }

        $text = is_string($value) || is_numeric($value) ? (string) $value : '—';

        return self::scalarValue($text, $field);
    }

    /** @param array<array-key, mixed> $value */
    private static function arrayValue(array $value, string $field): string
    {
        if (array_is_list($value)) {
            return implode('; ', array_map(fn ($item): string => self::value($item, $field), $value));
        }

        $title = $value['title'] ?? $value['label'] ?? $value['sku'] ?? (isset($value['id']) ? '#'.self::value($value['id']) : null);
        if ($title !== null) {
            return self::value($title).(array_key_exists('value', $value) ? ': '.self::value($value['value']) : '').self::properties($value);
        }

        return implode(', ', array_map(fn ($key): string => (AuditLabels::FIELDS[$key] ?? $key).': '.self::value($value[$key]), array_keys($value)));
    }

    private static function scalarValue(string $text, string $field): string
    {
        return match ($field) {
            'fields' => AuditLabels::FIELDS[$text] ?? $text,
            'status' => AuditLabels::STATUSES[$text] ?? $text,
            'contact_status' => ContactRequestStatus::tryFrom($text)?->label() ?? $text,
            'payment_status' => ['not_paid' => 'Не оплачен', 'pending' => 'Ожидается оплата', 'paid' => 'Оплачен', 'partially_paid' => 'Частично оплачен', 'refunded' => 'Возврат'][$text] ?? $text,
            'operation' => ['product' => 'Товары', 'image' => 'Фотографии', 'price_status' => 'Цены и статусы', 'group' => 'Объединения'][$text] ?? $text,
            default => $text,
        };
    }

    /** @param array<array-key, mixed> $value */
    private static function properties(array $value): string
    {
        $parts = [];
        foreach (['type', 'sort_order', 'is_required'] as $field) {
            if (array_key_exists($field, $value)) {
                $parts[] = AuditLabels::FIELDS[$field].': '.self::value($value[$field]);
            }
        }

        return $parts === [] ? '' : ' ('.implode(', ', $parts).')';
    }
}
