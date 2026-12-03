<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\OrderStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class ListOrdersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('viewAny', Order::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', 'max:50', 'exists:order_statuses,code', 'prohibits:statuses'],
            'statuses' => ['nullable', 'array', 'min:1', 'max:100'],
            'statuses.*' => ['required', 'string', 'max:50', 'distinct'],
            'payment_status' => ['nullable', Rule::enum(PaymentStatus::class)],
            'assignee_id' => ['nullable', 'integer', 'exists:users,id'],
            'unassigned' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    /** @return list<\Closure(Validator): void> */
    public function after(): array
    {
        return [$this->validateStatusCodes(...)];
    }

    private function validateStatusCodes(Validator $validator): void
    {
        $errors = $validator->errors();
        if ($errors->has('statuses')) {
            return;
        }

        $codesByField = [];
        foreach ($this->array('statuses') as $index => $code) {
            $field = "statuses.{$index}";
            if (is_string($code) && ! $errors->has($field)) {
                $codesByField[$field] = $code;
            }
        }
        if ($codesByField === []) {
            return;
        }

        $existing = OrderStatus::query()->whereIn('code', array_values($codesByField))->pluck('code')->flip();
        foreach ($codesByField as $field => $code) {
            if (! $existing->has($code)) {
                $validator->addFailure($field, 'Exists', ['order_statuses', 'code']);
            }
        }
    }
}
