<?php

namespace App\Http\Resources;

use App\Models\Order;
use Illuminate\Http\Request;

/** @extends ApiResource<Order> */
class AdminOrderSummaryResource extends ApiResource
{
    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'order_number' => $this->order_number,
            'customer' => ['name' => $this->customer_name, 'phone' => $this->customer_phone],
            'status' => $this->status,
            'assignee' => $this->whenLoaded('assignee', fn (): ?array => $this->assignee === null ? null : [
                'id' => $this->assignee->id,
                'name' => $this->assignee->name,
            ]),
            'payment_status' => $this->payment_status,
            'total_amount' => $this->total_amount,
            'created_at' => $this->created_at?->toAtomString(),
        ];
    }
}
