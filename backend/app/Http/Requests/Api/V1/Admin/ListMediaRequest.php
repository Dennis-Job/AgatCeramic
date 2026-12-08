<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Models\Media;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class ListMediaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('viewAny', Media::class);
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'kind' => ['sometimes', 'in:image,document'],
            'search' => ['nullable', 'string', 'max:255'],
        ];
    }
}
