<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Http\Requests\Api\V1\Admin\Concerns\ValidatesCategoryAssignments;
use Illuminate\Foundation\Http\FormRequest;

class ReplaceCategoryAttributesRequest extends FormRequest
{
    use ValidatesCategoryAssignments;

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, string>> */
    public function rules(): array
    {
        return $this->attributeRules();
    }
}
