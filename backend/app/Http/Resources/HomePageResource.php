<?php

namespace App\Http\Resources;

use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class HomePageResource extends JsonResource
{
    public static $wrap = 'data';

    /** @var array<string, mixed> */
    private readonly array $payload;

    /** @param array<string, mixed> $payload */
    public function __construct(array $payload)
    {
        $this->payload = $payload;
        parent::__construct($payload);
    }

    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        $payload = $this->payload;
        if (isset($payload['blocks'])) {
            /** @var list<array<string, mixed>> $blocks */
            $blocks = $payload['blocks'];
            $payload['blocks'] = $this->serializeBlocks($blocks, $request);
        }
        if (isset($payload['page'])) {
            /** @var array{blocks: list<array<string, mixed>>} $page */
            $page = $payload['page'];
            $payload['page'] = [...$page, 'blocks' => $this->serializeBlocks($page['blocks'], $request)];
        }

        return $payload;
    }

    /**
     * @param  list<array<string, mixed>>  $blocks
     * @return list<array<string, mixed>>
     */
    private function serializeBlocks(array $blocks, Request $request): array
    {
        foreach ($blocks as &$block) {
            if ($block['type'] !== 'catalog') {
                continue;
            }
            /** @var array{tabs?: list<array{items: list<Product|array<string, mixed>>}>} $data */
            $data = $block['data'];
            if (isset($data['tabs'])) {
                foreach ($data['tabs'] as &$tab) {
                    $tab['items'] = array_map(static fn (Product|array $item): array => $item instanceof Product
                        ? (new PublicProductCardResource($item))->resolve($request)
                        : $item, $tab['items']);
                }
                unset($tab);
            }
            $block['data'] = $data;
        }

        return $blocks;
    }
}
