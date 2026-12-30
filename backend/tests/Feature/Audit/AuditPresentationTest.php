<?php

namespace Tests\Feature\Audit;

use App\Enums\PaymentStatus;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use App\Models\ContactRequest;
use App\Models\Order;
use App\Models\OrderStatus;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use App\Queries\AuditLogQuery;
use App\Services\AdminUserManagementService;
use App\Services\AuditLogService;
use App\Services\BrandManagementService;
use App\Services\OrderStatusManagementService;
use App\Support\AuditEventPresenter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AuditPresentationTest extends TestCase
{
    use RefreshDatabase;

    public function test_detail_sections_preserve_order_labels_and_partial_changes(): void
    {
        $metadata = [
            'payment_amount' => '2400.00',
            'to_assignee_id' => 42,
            'from_assignee_id' => null,
            'to_payment_status' => 'partially_paid',
            'from_payment_status' => 'not_paid',
            'changes' => [
                'price' => ['before' => '0.00', 'after' => '2400.00'],
                'old_price' => ['before' => '2500.00'],
                'brand_id' => ['after' => 12],
                'description' => [],
                'stock_quantity' => 0,
                'unit' => null,
            ],
            'values' => ['sku' => '00123', 'title' => 'Плитка', 'is_active' => false, 'description' => ''],
        ];

        $this->assertSame([
            ['label' => 'SKU', 'value' => '00123'],
            ['label' => 'Название', 'value' => 'Плитка'],
            ['label' => 'Активность', 'value' => 'Нет'],
            ['label' => 'Цена', 'value' => '0.00 → 2400.00'],
            ['label' => 'Старая цена', 'value' => '2500.00 → —'],
            ['label' => 'Бренд (ID)', 'value' => '— → 12'],
            ['label' => 'Описание', 'value' => '— → —'],
            ['label' => 'Остаток', 'value' => '0'],
            ['label' => 'Статус оплаты', 'value' => 'Не оплачен → Частично оплачен'],
            ['label' => 'Ответственный (ID)', 'value' => '— → 42'],
            ['label' => 'Сумма оплаты', 'value' => '2400.00'],
        ], AuditEventPresenter::details($metadata));
    }

    public function test_nested_values_keep_reference_precedence_properties_and_unknown_business_keys(): void
    {
        $this->assertSame([
            ['label' => 'Характеристики категории', 'value' => 'Размер: 60; 120 (Тип: number, Порядок: 0, Обязательная характеристика: Нет); Цвет: Белый; AC-01; #17; technical_key: Сохранённое значение, Порядок: 2'],
            ['label' => 'legacy_key', 'value' => 'legacy_value'],
            ['label' => 'Роли', 'value' => 'manager · Менеджер'],
        ], AuditEventPresenter::details(['values' => [
            'attributes' => [
                ['title' => 'Размер', 'label' => 'Игнорировать', 'sku' => 'AC-00', 'id' => 9, 'value' => [60, 120], 'is_required' => false, 'sort_order' => 0, 'type' => 'number', 'ignored' => 'Не выводить'],
                ['label' => 'Цвет', 'sku' => 'AC-00', 'value' => 'Белый'],
                ['sku' => 'AC-01', 'id' => 8],
                ['id' => 17],
                ['technical_key' => 'Сохранённое значение', 'sort_order' => 2],
            ],
            'legacy_key' => 'legacy_value',
            'roles' => ['manager · Менеджер'],
        ]]));
    }

    public function test_import_and_operational_details_use_the_explicit_field_order(): void
    {
        $metadata = [
            'fields' => ['price', 'is_active', 'legacy_key'], 'import_id' => 5, 'operation' => 'price_status',
            'total' => 4, 'processed' => 3, 'created' => 1, 'updated' => 2, 'replaced' => 0, 'failed' => 1,
            'automatic' => false, 'trigger_image_id' => null, 'trigger_product_id' => 12, 'source_product_id' => 13,
            'synchronized' => true, 'payment_amount' => '0.00',
        ];

        $this->assertSame([
            ['label' => 'Изменённые поля', 'value' => 'Цена; Активность; legacy_key'],
            ['label' => 'Импорт (ID)', 'value' => '5'],
            ['label' => 'Операция импорта', 'value' => 'Цены и статусы'],
            ['label' => 'Всего строк', 'value' => '4'],
            ['label' => 'Обработано строк', 'value' => '3'],
            ['label' => 'Создано', 'value' => '1'],
            ['label' => 'Обновлено', 'value' => '2'],
            ['label' => 'Заменено', 'value' => '0'],
            ['label' => 'Ошибок', 'value' => '1'],
            ['label' => 'Автоматическое изменение', 'value' => 'Нет'],
            ['label' => 'Причина: фото (ID)', 'value' => '—'],
            ['label' => 'Причина: товар (ID)', 'value' => '12'],
            ['label' => 'Исходный товар (ID)', 'value' => '13'],
            ['label' => 'Синхронизировано из объединения', 'value' => 'Да'],
            ['label' => 'Сумма оплаты', 'value' => '0.00'],
        ], AuditEventPresenter::details(array_reverse($metadata, true) + ['unknown' => 'Не выводить']));
        $this->assertSame([], AuditEventPresenter::details(['fields' => [], 'total' => [], 'unknown' => 'Не выводить']));
    }

    /**
     * @param  array<array-key, mixed>  $metadata
     * @param  list<array{label: string, value: string}>  $expected
     */
    #[DataProvider('legacyDetails')]
    public function test_legacy_and_incomplete_details(array $metadata, string $action, array $expected): void
    {
        $this->assertSame($expected, AuditEventPresenter::details($metadata, $action));
    }

    /** @return iterable<string, array{array<array-key, mixed>, string, list<array{label: string, value: string}>}> */
    public static function legacyDetails(): iterable
    {
        yield 'empty event' => [[], '', []];
        yield 'invalid sections' => [['values' => 'legacy', 'changes' => false], '', []];
        yield 'missing old status' => [['to_status' => 'processing'], 'order.status-changed', [['label' => 'Статус заказа', 'value' => '— → В обработке']]];
        yield 'frozen labels' => [['from_status' => 'new', 'to_status' => 'ready', 'from_status_label' => 'Создан', 'to_status_label' => 'Готов'], 'order.status-changed', [['label' => 'Статус заказа', 'value' => 'Создан → Готов']]];
        yield 'contact statuses' => [['from_status' => 'new', 'to_status' => 'awaiting_client'], 'contact.status-changed', [['label' => 'Статус обращения', 'value' => 'Новое → Ожидает клиента']]];
        yield 'unknown statuses' => [['from_status' => 'archived', 'to_status' => null], 'order.status-changed', [['label' => 'Статус заказа', 'value' => 'archived → —']]];
        yield 'payment refunded' => [['from_payment_status' => 'paid', 'to_payment_status' => 'refunded'], '', [['label' => 'Статус оплаты', 'value' => 'Оплачен → Возврат']]];
        yield 'payment pending' => [['to_payment_status' => 'pending'], '', [['label' => 'Статус оплаты', 'value' => '— → Ожидается оплата']]];
        yield 'unknown payment status' => [['to_payment_status' => 'legacy_payment'], '', [['label' => 'Статус оплаты', 'value' => '— → legacy_payment']]];
        yield 'removed assignee' => [['from_assignee_id' => 7, 'to_assignee_id' => null], '', [['label' => 'Ответственный (ID)', 'value' => '7 → —']]];
        yield 'null assignee' => [['to_assignee_id' => null], '', [['label' => 'Ответственный (ID)', 'value' => '— → —']]];
        yield 'operation labels' => [['operation' => ['product', 'image', 'group', 'legacy_operation']], '', [['label' => 'Операция импорта', 'value' => 'Товары; Фотографии; Объединения; legacy_operation']]];
        yield 'unsupported scalar value' => [['values' => ['title' => new \stdClass]], '', []];
    }

    public function test_summary_preserves_identity_and_unknown_action_fallbacks(): void
    {
        $this->assertSame('Создан товар: SKU 00123 · Плитка', AuditEventPresenter::summary('product.created', ['sku' => '00123', 'name' => 'Плитка'], 'Product', 9));
        $this->assertSame('product.legacy: Product #9', AuditEventPresenter::summary('product.legacy', [], 'Product', 9));
        $this->assertSame('product.legacy', AuditEventPresenter::summary('product.legacy', [], null, null));
        $this->assertSame('Создан товар: SKU 00123', AuditEventPresenter::summary('product.created', ['sku' => '00123'], null, null));
        $this->assertSame('Создан товар: —', AuditEventPresenter::summary('product.created', ['name' => ''], 'Product', 9));
    }

    public function test_nested_sensitive_values_are_masked_before_presentation(): void
    {
        $log = app(AuditLogService::class)->record(null, 'product.updated', null, [
            'values' => [
                'title' => 'Связаться: person@example.test / +7 (999) 123-45-67',
                'attributes' => [['title' => 'Контакт', 'value' => ['email' => 'nested@example.test', 'phone' => '+79991234567', 'token' => 'nested-secret']]],
            ],
            'changes' => ['password' => ['before' => 'old-secret', 'after' => 'new-secret']],
            'unknown' => 'Не выводить',
        ]);
        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log->fresh())))->toArray(Request::create('/'));

        $this->assertSame([
            ['label' => 'Название', 'value' => 'Связаться: [redacted] / [redacted]'],
            ['label' => 'Характеристики категории', 'value' => 'Контакт: Email: [redacted], phone: [redacted], token: [redacted]'],
            ['label' => 'Пароль', 'value' => '[redacted]'],
            ['label' => 'Действие', 'value' => 'Изменён товар'],
        ], $data['details']);
        $json = json_encode($data, JSON_THROW_ON_ERROR);
        foreach (['person@example.test', 'nested@example.test', '999', 'nested-secret', 'old-secret', 'new-secret'] as $sensitive) {
            $this->assertStringNotContainsString($sensitive, $json);
        }
    }

    public function test_product_identity_and_initial_values_survive_rename_and_deletion(): void
    {
        $actor = User::factory()->create();
        $product = Product::factory()->create(['name' => 'Плитка Агат', 'sku' => 'AC-12345', 'price' => '2400.00']);
        $log = app(AuditLogService::class)->record($actor, 'product.created', $product);
        $product->update(['name' => 'Позднее название']);
        $product->delete();

        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log->fresh())))->toArray(Request::create('/'));

        $this->assertSame('Плитка Агат', $data['entity']['name']);
        $this->assertContains(['label' => 'SKU', 'value' => 'AC-12345'], $data['details']);
        $this->assertSame('2400.00', $log->fresh()->metadata['values']['price']);
        $this->assertContains(['label' => 'Действие', 'value' => 'Создан товар: SKU AC-12345 · Плитка Агат'], $data['details']);
        $this->assertContains(['label' => 'Цена', 'value' => '2400.00'], $data['details']);
    }

    public function test_existing_order_status_metadata_is_presented_without_rewriting_history(): void
    {
        $order = Order::factory()->create(['order_number' => 'AC-1048']);
        $log = AuditLog::query()->create([
            'actor_id' => User::factory()->create()->id,
            'action' => 'order.status-changed',
            'entity_type' => Order::class,
            'entity_id' => $order->id,
            'entity_snapshot' => ['order_number' => 'AC-1048'],
            'metadata' => ['from_status' => 'new', 'to_status' => 'processing'],
            'occurred_at' => now(),
        ]);
        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log)))->toArray(Request::create('/'));

        $this->assertSame('Заказ №AC-1048', $data['entity']['name']);
        $this->assertContains(['label' => 'Номер заказа', 'value' => 'AC-1048'], $data['details']);
        $this->assertContains(['label' => 'Статус заказа', 'value' => 'Новый → В обработке'], $data['details']);
        $this->assertSame(['from_status' => 'new', 'to_status' => 'processing'], $log->fresh()->metadata);
    }

    public function test_saved_field_changes_are_readable_and_secrets_remain_masked(): void
    {
        $product = Product::factory()->create(['sku' => 'AUDIT-PRICE-CHANGE']);
        $log = app(AuditLogService::class)->record(User::factory()->create(), 'product.updated', $product, [
            'changes' => ['price' => ['before' => '2400.00', 'after' => '2650.00']],
            'password' => 'do-not-store-this',
            'comment' => 'person@example.test +7 (999) 123-45-67',
        ]);
        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log)))->toArray(Request::create('/'));

        $this->assertContains(['label' => 'Цена', 'value' => '2400.00 → 2650.00'], $data['details']);
        $this->assertStringNotContainsString('do-not-store-this', json_encode($data));
        $this->assertStringNotContainsString('person@example.test', json_encode($data));
        $this->assertStringNotContainsString('999', json_encode($data));
    }

    public function test_employee_details_use_historical_role_labels_without_duplicate_fields(): void
    {
        $user = User::factory()->create();
        $role = Role::factory()->create(['name' => 'Менеджер', 'slug' => 'manager']);
        $user->roles()->attach($role);
        $log = app(AuditLogService::class)->record($user, 'admin-user.created', $user, ['status' => 'active', 'role_ids' => [$role->id]]);
        $role->update(['name' => 'Новое имя роли']);
        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log)))->toArray(Request::create('/'));
        $labels = array_column($data['details'], 'label');

        $this->assertSame(array_values(array_unique($labels)), $labels);
        $this->assertContains(['label' => 'Роли', 'value' => 'manager · Менеджер'], $data['details']);
    }

    public function test_contact_status_is_not_mislabeled_as_an_order_change(): void
    {
        $contact = ContactRequest::factory()->create();
        $log = app(AuditLogService::class)->record(User::factory()->create(), 'contact.status-changed', $contact, ['from_status' => 'new', 'to_status' => 'awaiting_client']);
        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log)))->toArray(Request::create('/'));

        $this->assertContains(['label' => 'Статус обращения', 'value' => 'Новое → Ожидает клиента'], $data['details']);
    }

    public function test_status_only_employee_update_does_not_resolve_unchanged_roles_from_live_data(): void
    {
        $user = User::factory()->create();
        $role = Role::factory()->create(['name' => 'Original role']);
        $user->roles()->attach($role);
        $permission = Permission::factory()->create(['code' => 'admin-users.manage']);
        $managerRole = Role::factory()->hasAttached($permission)->create();
        $manager = User::factory()->hasAttached($managerRole)->create();
        app(AdminUserManagementService::class)->update($manager, $user, ['status' => 'blocked']);
        $log = AuditLog::query()->where('action', 'admin-user.updated')->sole();
        $role->update(['name' => 'Later renamed role']);
        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log)))->toArray(Request::create('/'));

        $this->assertStringNotContainsString('Later renamed role', json_encode($data['details'], JSON_THROW_ON_ERROR));
        $this->assertContains(['label' => 'Статус', 'value' => 'Активен → Заблокирован'], $data['details']);
    }

    public function test_numeric_business_identifiers_are_not_mistaken_for_phone_numbers(): void
    {
        $product = Product::factory()->create(['sku' => '1234567890123', 'barcode' => '9876543210987']);
        $log = app(AuditLogService::class)->record(User::factory()->create(), 'product.created', $product, ['note' => '+7 (999) 123-45-67']);

        $this->assertSame('1234567890123', $log->metadata['values']['sku']);
        $this->assertSame('9876543210987', $log->metadata['values']['barcode']);
        $this->assertSame('[redacted]', $log->metadata['note']);
    }

    public function test_payment_status_enums_are_saved_and_presented_as_safe_business_values(): void
    {
        $log = app(AuditLogService::class)->record(User::factory()->create(), 'order.payment-registered', Order::factory()->create(), [
            'from_payment_status' => PaymentStatus::NotPaid, 'to_payment_status' => 'paid', 'payment_amount' => '2400.00',
        ]);
        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log)))->toArray(Request::create('/'));

        $this->assertSame('not_paid', $log->metadata['from_payment_status']);
        $this->assertContains(['label' => 'Статус оплаты', 'value' => 'Не оплачен → Оплачен'], $data['details']);
        $this->assertContains(['label' => 'Сумма оплаты', 'value' => '2400.00'], $data['details']);
    }

    public function test_order_status_labels_are_frozen_at_event_time(): void
    {
        $target = OrderStatus::factory()->create(['code' => 'ready_for_pickup', 'name' => 'Готов к выдаче']);
        $order = Order::factory()->create(['status' => 'new']);
        app(OrderStatusManagementService::class)->update(User::factory()->create(), $order, $target->code);
        $log = AuditLog::query()->where('action', 'order.status-changed')->sole();
        $target->update(['name' => 'Позднее название статуса']);
        $data = (new AuditLogResource(app(AuditLogQuery::class)->prepare($log)))->toArray(Request::create('/'));

        $this->assertContains(['label' => 'Статус заказа', 'value' => 'Новый → Готов к выдаче'], $data['details']);
    }

    public function test_created_snapshot_includes_actual_database_defaults(): void
    {
        app(BrandManagementService::class)->create(User::factory()->create(), ['name' => 'Minimal brand', 'slug' => 'minimal-brand']);
        $log = AuditLog::query()->where('action', 'brand.created')->sole();

        $this->assertTrue($log->metadata['values']['is_active']);
    }
}
