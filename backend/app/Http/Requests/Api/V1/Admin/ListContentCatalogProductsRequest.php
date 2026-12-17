<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Models\Page;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class ListContentCatalogProductsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('viewAny', Page::class);
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'search' => ['required_without:ids', 'prohibits:ids', 'string', 'min:2', 'max:100'],
            'ids' => ['required_without:search', 'list', 'array', 'min:1', 'max:100'],
            'ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', $this->has('ids') ? 'max:100' : 'max:25'],
        ];
    }
}
