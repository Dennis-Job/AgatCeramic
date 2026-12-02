<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Validation\Rule;

class UpdateSiteAppearanceRequest extends UpdateHomePageRequest
{
    /** @return array<string, list<mixed>> */
    #[\Override]
    public function rules(): array
    {
        $rules = array_filter(parent::rules(), static fn (string $field): bool => $field === 'header' || $field === 'footer' || str_starts_with($field, 'header.') || str_starts_with($field, 'footer.'), ARRAY_FILTER_USE_KEY);
        $rules['filters'] = ['sometimes', 'required', 'array:visible_options_limit'];
        $rules['filters.visible_options_limit'] = [
            'present_with:filters',
            Rule::requiredIf(fn (): bool => $this->limitWasAnEmptyJsonString()),
            'nullable',
            'integer:strict',
            'between:1,9007199254740991',
        ];

        return $rules;
    }

    private function limitWasAnEmptyJsonString(): bool
    {
        $field = 'filters.visible_options_limit';

        // ConvertEmptyStringsToNull also runs for JSON. Only an explicit null clears the setting.
        return $this->isJson()
            && $this->has($field)
            && $this->input($field) === null
            && is_string(data_get(json_decode($this->getContent(), true), $field));
    }
}
