<?php

namespace App\Models;

use Database\Factories\OrderItemFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property-read numeric-string $unit_price
 * @property-read numeric-string $line_total
 */
#[Fillable([
    'order_id', 'product_id', 'product_name', 'product_sku', 'unit_price', 'quantity', 'line_total',
    'catalog_product_id', 'catalog_category_id', 'catalog_category_name', 'catalog_brand_id', 'catalog_brand_name',
])]
class OrderItem extends Model
{
    /** @use HasFactory<OrderItemFactory> */
    use HasFactory;

    /** @return BelongsTo<Order, $this> */
    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** @return array<string, string> */
    #[\Override]
    protected function casts(): array
    {
        return [
            'unit_price' => 'decimal:2',
            'quantity' => 'integer',
            'line_total' => 'decimal:2',
            'catalog_product_id' => 'integer',
            'catalog_category_id' => 'integer',
            'catalog_brand_id' => 'integer',
        ];
    }
}
