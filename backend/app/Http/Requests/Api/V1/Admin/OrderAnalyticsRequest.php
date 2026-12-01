<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Enums\OrderAnalyticsPeriod;
use App\Models\Order;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class OrderAnalyticsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('viewAnalytics', Order::class);
    }

    /** @return array{period: list<string|Enum>} */
    public function rules(): array
    {
        return ['period' => ['sometimes', 'required', Rule::enum(OrderAnalyticsPeriod::class)]];
    }

    public function period(): OrderAnalyticsPeriod
    {
        return $this->enum('period', OrderAnalyticsPeriod::class) ?? OrderAnalyticsPeriod::Month;
    }
}
