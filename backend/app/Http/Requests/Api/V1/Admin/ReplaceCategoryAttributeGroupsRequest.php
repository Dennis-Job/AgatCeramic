<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Http\Requests\Api\V1\Admin\Concerns\ValidatesCategoryAssignments;
use Illuminate\Foundation\Http\FormRequest;

class ReplaceCategoryAttributeGroupsRequest extends FormRequest
{
    use ValidatesCategoryAssignments;

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return $this->groupRules();
    }
}
