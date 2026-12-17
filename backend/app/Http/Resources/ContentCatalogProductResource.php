<?php

namespace App\Http\Resources;

use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/** @extends ApiResource<Product> */
class ContentCatalogProductResource extends ApiResource
{
    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        $image = $this->primaryImage;
        if ($image?->disk !== 'public') {
            $image = null;
        }

        return [
            'id' => $this->id,
            'name' => $this->name,
            'sku' => $this->sku ?? '',
            'price' => $this->price,
            'unit' => $this->unit,
            'image_url' => $image === null ? null : Storage::disk('public')->url($image->path),
            'image_alt' => $image?->alt,
        ];
    }
}
