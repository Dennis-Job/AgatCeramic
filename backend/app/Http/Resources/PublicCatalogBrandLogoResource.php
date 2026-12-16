<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PublicCatalogBrandLogoResource extends PublicCatalogBrandResource
{
    /** @return array{id: int, name: string, slug: string, logo_url: string|null} */
    #[\Override]
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'logo_url' => $this->logo === null ? null : Storage::disk('public')->url($this->logo->path),
        ];
    }
}
