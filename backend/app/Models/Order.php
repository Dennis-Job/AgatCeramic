<?php

namespace App\Models;

use App\Enums\PaymentStatus;
use Carbon\CarbonImmutable;
use Database\Factories\OrderFactory;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property-read numeric-string $total_amount
 * @property-read CarbonImmutable|null $paid_at
 */
#[Fillable(['order_number', 'customer_id', 'customer_order_sequence', 'customer_name', 'customer_phone', 'customer_email', 'delivery_address', 'customer_comment', 'status', 'payment_status', 'payment_amount', 'payment_method', 'payment_reference', 'total_amount', 'paid_at', 'completed_at', 'anonymized_at', 'commercial_retention_until', 'assignee_id', 'assigned_at'])]
class Order extends Model
{
    /** @use HasFactory<OrderFactory> */
    use HasFactory;

    /** @param Builder<Order> $query */
    #[Scope]
    protected function fullyPaid(Builder $query): void
    {
        $query->where('orders.payment_status', PaymentStatus::Paid)
            ->whereNotNull('orders.payment_amount');
    }

    /** @return BelongsTo<User, $this> */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    /** @return HasMany<OrderItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    /** @return HasMany<OrderStatusHistory, $this> */
    public function statusHistory(): HasMany
    {
        return $this->hasMany(OrderStatusHistory::class);
    }

    /** @return HasMany<OrderComment, $this> */
    public function comments(): HasMany
    {
        return $this->hasMany(OrderComment::class);
    }

    /** @return BelongsTo<OrderStatus, $this> */
    public function statusDefinition(): BelongsTo
    {
        return $this->belongsTo(OrderStatus::class, 'status', 'code');
    }

    /** @return Attribute<CarbonImmutable|null, DateTimeInterface|string|null> */
    protected function paidAt(): Attribute
    {
        // The column has no time zone. Admin has historically submitted UTC timestamps.
        return Attribute::make(
            get: static fn (mixed $value): ?CarbonImmutable => is_string($value) ? CarbonImmutable::parse($value, 'UTC') : null,
            set: static fn (DateTimeInterface|string|null $value): ?string => $value === null
                ? null
                : CarbonImmutable::parse($value, 'UTC')->utc()->toDateTimeString(),
        )->withoutObjectCaching();
    }

    /** @return array<string, string> */
    #[\Override]
    protected function casts(): array
    {
        return [
            'customer_id' => 'integer',
            'customer_order_sequence' => 'integer',
            'payment_status' => PaymentStatus::class,
            'payment_amount' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'assignee_id' => 'integer',
            'assigned_at' => 'datetime',
            'completed_at' => 'datetime',
            'anonymized_at' => 'datetime',
            'commercial_retention_until' => 'datetime',
        ];
    }
}
