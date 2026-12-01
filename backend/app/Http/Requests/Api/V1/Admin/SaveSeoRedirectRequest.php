<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Support\SeoRedirectPath;
use Illuminate\Foundation\Http\FormRequest;

class SaveSeoRedirectRequest extends FormRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        $path = ['required', 'string', 'max:1024', 'regex:'.SeoRedirectPath::PATTERN];

        return ['source_path' => $path, 'target_path' => [...$path, 'different:source_path']];
    }

    /** @return array<string, string> */
    #[\Override]
    public function messages(): array
    {
        return [
            'source_path.regex' => 'Укажите путь на сайте без параметров и якоря, например /old-page.',
            'target_path.regex' => 'Укажите путь на сайте без параметров и якоря, например /catalog.',
            'target_path.different' => 'Исходный и целевой адреса должны различаться.',
        ];
    }
}
