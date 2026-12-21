<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Models\Store;
use Illuminate\Support\Facades\Gate;

class StoreStoreRequest extends StoreDetailsRequest
{
    public function authorize(): bool
    {
        return Gate::allows('create', Store::class);
    }
}
