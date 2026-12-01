<?php

namespace App\Http\Resources;

use App\Models\SeoRedirect;
use Illuminate\Http\Request;

/** @extends ApiResource<SeoRedirect> */
class SeoRedirectResource extends ApiResource
{
    public function __construct(private readonly SeoRedirect $redirect)
    {
        parent::__construct($redirect);
    }

    /** @return array{id: int, source_path: string, target_path: string} */
    #[\Override]
    public function toArray(Request $request): array
    {
        return ['id' => $this->redirect->id, 'source_path' => $this->redirect->source_path, 'target_path' => $this->redirect->target_path];
    }
}
