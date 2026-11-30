<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Enums\SeoRobots;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class ReplaceSeoMetadataRequest extends FormRequest
{
    /** @return array<string, list<string|Enum>> */
    public function rules(): array
    {
        return [
            'title' => ['present', 'nullable', 'string', 'max:255', 'not_regex:/\x00/'],
            'description' => ['present', 'nullable', 'string', 'max:2000', 'not_regex:/\x00/'],
            'og_title' => ['present', 'nullable', 'string', 'max:255', 'not_regex:/\x00/'],
            'og_description' => ['present', 'nullable', 'string', 'max:2000', 'not_regex:/\x00/'],
            'og_image_media_id' => ['present', 'nullable', 'integer', 'min:1'],
            'robots' => ['sometimes', 'nullable', 'string', Rule::enum(SeoRobots::class)],
            'canonical_path' => ['sometimes', 'nullable', 'string', 'max:1024', 'regex:~\A/(?!(?:preview|cart|checkout|home)(?:/|\z))(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:/[a-z0-9]+(?:-[a-z0-9]+)*)*)?\z~'],
        ];
    }

    /** @return array<string, string> */
    #[\Override]
    public function messages(): array
    {
        return [
            'robots.enum' => 'Выберите доступное правило индексации.',
            'canonical_path.regex' => 'Укажите путь публичной страницы витрины, например /products/atlas. Допустимы строчные латинские буквы, цифры, дефисы и косые черты.',
        ];
    }

    /** @return array{title: ?string, description: ?string, og_title: ?string, og_description: ?string, og_image_media_id: ?int, canonical_path?: ?string, robots?: ?string} */
    public function fields(): array
    {
        /** @var array{title: ?string, description: ?string, og_title: ?string, og_description: ?string, og_image_media_id: int|string|null, canonical_path?: ?string, robots?: ?string} $fields */
        $fields = $this->validated();
        $image = $fields['og_image_media_id'];

        return [...$fields, 'og_image_media_id' => $image === null ? null : (int) $image];
    }
}
