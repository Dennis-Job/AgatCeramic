<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;

class ReplaceSeoMetadataRequest extends FormRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'title' => ['present', 'nullable', 'string', 'max:255', 'not_regex:/\x00/'],
            'description' => ['present', 'nullable', 'string', 'max:2000', 'not_regex:/\x00/'],
            'og_title' => ['present', 'nullable', 'string', 'max:255', 'not_regex:/\x00/'],
            'og_description' => ['present', 'nullable', 'string', 'max:2000', 'not_regex:/\x00/'],
            'og_image_media_id' => ['present', 'nullable', 'integer', 'min:1'],
        ];
    }

    /** @return array{title: ?string, description: ?string, og_title: ?string, og_description: ?string, og_image_media_id: ?int} */
    public function fields(): array
    {
        /** @var array{title: ?string, description: ?string, og_title: ?string, og_description: ?string, og_image_media_id: int|string|null} $fields */
        $fields = $this->validated();
        $image = $fields['og_image_media_id'];

        return [...$fields, 'og_image_media_id' => $image === null ? null : (int) $image];
    }
}
