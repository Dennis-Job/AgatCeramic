<?php

namespace App\Http\Resources;

use App\Data\PublicCatalogContext;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicCatalogContextResource extends JsonResource
{
    public static $wrap = null;

    public function __construct(private readonly PublicCatalogContext $context)
    {
        parent::__construct($context);
    }

    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        $data = ['category_navigation' => (new PublicCatalogNavigationResource($this->context->navigation))->resolve($request)];
        if ($this->context->filters !== null) {
            $data['filters'] = $this->context->filters;
        }

        return $data;
    }
}
