<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class PublicCatalogScopeRequest extends FormRequest
{
    protected const array SLUG_RULES = ['string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/'];

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'category' => ['sometimes', 'nullable', ...self::SLUG_RULES],
            'brand' => ['required_with:collection_slug', 'nullable', ...self::SLUG_RULES],
            'collection_slug' => ['sometimes', 'nullable', ...self::SLUG_RULES],
            'category_descendants' => ['sometimes', 'boolean'],
        ];
    }
}
