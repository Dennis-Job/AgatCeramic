<?php

namespace App\Http\Resources;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Http\Request;

final class AdminSeoEntityDetailResource extends AdminSeoEntityResource
{
    /** @param array{title: string, description: string, og_title: string, og_description: string, og_image_url: ?string, canonical_path: string, robots: string} $defaults */
    public function __construct(Product|Category|Brand $entity, private readonly array $defaults)
    {
        parent::__construct($entity);
    }

    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        $metadata = $this->entity->seoMetadata;

        return [
            ...parent::toArray($request),
            'defaults' => $this->defaults,
            'seo' => [...SeoMetadataData::forPublic($metadata), 'og_image_media_id' => $metadata?->og_image_media_id],
        ];
    }
}
