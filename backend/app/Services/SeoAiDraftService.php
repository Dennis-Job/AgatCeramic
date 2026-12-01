<?php

namespace App\Services;

use App\Enums\SeoEntityType;
use App\Exceptions\SeoAiGenerationException;
use App\Integrations\Seo\LocalSeoAiClient;
use App\Models\Category;
use App\Models\Product;

final class SeoAiDraftService
{
    public function __construct(private readonly LocalSeoAiClient $client) {}

    public function available(): bool
    {
        return $this->client->available();
    }

    /** @return list<array{title: string, description: string}> */
    public function generate(SeoEntityType $type, int $id): array
    {
        if (! $this->client->available()) {
            throw new SeoAiGenerationException(unavailable: true);
        }

        $entity = $type->model()::query()->findOrFail($id);
        $facts = ['type' => $type->value, 'name' => $entity->name];
        if ($entity instanceof Product) {
            $entity->load('category:id,name', 'brand:id,name', 'collection:id,name');
            $facts += [
                'category' => $entity->category?->name,
                'brand' => $entity->brand?->name,
                'collection' => $entity->collection?->name,
            ];
        } elseif ($entity instanceof Category) {
            $entity->load('parent:id,name');
            $facts['parent_category'] = $entity->parent?->name;
        }

        return $this->client->generate(array_filter($facts, static fn (?string $value): bool => $value !== null));
    }
}
