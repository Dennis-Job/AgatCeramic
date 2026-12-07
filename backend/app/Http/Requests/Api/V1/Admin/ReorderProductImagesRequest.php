<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;

class ReorderProductImagesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'image_ids' => ['required', 'array', 'list'],
            'image_ids.*' => ['required', 'integer:strict', 'min:1', 'distinct:strict'],
        ];
    }

    /** @return list<int> */
    public function imageIds(): array
    {
        $ids = [];
        foreach (array_keys($this->safe()->array('image_ids')) as $index) {
            $ids[] = $this->integer("image_ids.{$index}");
        }

        return $ids;
    }
}
