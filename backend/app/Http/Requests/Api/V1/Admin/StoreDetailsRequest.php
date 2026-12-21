<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Rules\StoreMapEmbed;
use App\Support\RussianPhoneNumber;
use Illuminate\Foundation\Http\FormRequest;

abstract class StoreDetailsRequest extends FormRequest
{
    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $providers = array_keys(StoreMapEmbed::PROVIDERS);
        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'address' => ['required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'regex:'.RussianPhoneNumber::PATTERN],
            'is_published' => ['sometimes', 'boolean'],
            'image_media_id' => ['nullable', 'integer', 'min:1'],
            'map_embeds' => ['nullable', 'array:'.implode(',', $providers)],
        ];
        foreach ($providers as $provider) {
            $rules["map_embeds.$provider"] = ['bail', 'nullable', 'string', 'max:'.StoreMapEmbed::MAX_LENGTH, new StoreMapEmbed($provider)];
        }

        return $rules;
    }

    #[\Override]
    protected function prepareForValidation(): void
    {
        if ($this->has('phone')) {
            $this->merge(['phone' => RussianPhoneNumber::normalize($this->input('phone')) ?? $this->input('phone')]);
        }
    }
}
