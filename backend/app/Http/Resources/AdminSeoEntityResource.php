<?php

namespace App\Http\Resources;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Support\CatalogSeoImage;
use Illuminate\Http\Request;

/** @extends ApiResource<Product|Category|Brand> */
class AdminSeoEntityResource extends ApiResource
{
    public function __construct(protected readonly Product|Category|Brand $entity)
    {
        parent::__construct($entity);
    }

    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->entity->id,
            'name' => $this->entity->name,
            'slug' => $this->entity->slug,
            'image_url' => CatalogSeoImage::url($this->entity),
        ];
    }
}
