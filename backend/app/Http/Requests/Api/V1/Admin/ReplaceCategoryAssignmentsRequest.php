<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Http\Requests\Api\V1\Admin\Concerns\ValidatesCategoryAssignments;
use Illuminate\Foundation\Http\FormRequest;

final class ReplaceCategoryAssignmentsRequest extends FormRequest
{
    use ValidatesCategoryAssignments;

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            ...$this->groupRules(),
            ...$this->attributeRules(),
            'attribute_groups.*.sort_order' => ['sometimes', 'integer', 'min:0', 'max:2147483647'],
            'revision' => ['required', 'string', 'regex:/\A[0-9a-f]{64}\z/'],
        ];
    }
}
