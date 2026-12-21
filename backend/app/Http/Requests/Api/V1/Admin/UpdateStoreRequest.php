<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Support\Facades\Gate;

class UpdateStoreRequest extends StoreDetailsRequest
{
    public function authorize(): bool
    {
        return Gate::allows('update', $this->route('store'));
    }

    /** @return array<string, list<mixed>> */
    #[\Override]
    public function rules(): array
    {
        $rules = parent::rules();
        array_unshift($rules['name'], 'sometimes');
        array_unshift($rules['address'], 'sometimes');

        return $rules;
    }
}
