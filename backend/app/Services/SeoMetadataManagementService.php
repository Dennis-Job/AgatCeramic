<?php

namespace App\Services;

use App\Enums\SeoEntityType;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Media;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SeoMetadataManagementService
{
    public function __construct(private readonly AuditLogService $audit) {}

    /** @param array{title: ?string, description: ?string, og_title: ?string, og_description: ?string, og_image_media_id: ?int, canonical_path?: ?string, robots?: ?string} $fields */
    public function replace(User $actor, SeoEntityType $type, int $id, array $fields): Product|Category|Brand
    {
        return DB::transaction(function () use ($actor, $type, $id, $fields): Product|Category|Brand {
            $entity = $type->model()::query()->lockForUpdate()->findOrFail($id);
            $image = $this->publicImage($fields['og_image_media_id']);
            $metadata = $entity->seoMetadata()->firstOrNew();
            $metadata->fill($fields);
            // Older clients can omit canonical_path and robots. Keep stored overrides when checking for an empty row.
            $overrides = array_filter(
                [...$fields, 'canonical_path' => $metadata->canonical_path, 'robots' => $metadata->robots],
                static fn (string|int|null $value): bool => $value !== null,
            );
            $changed = array_keys(array_intersect_key($metadata->getDirty(), $metadata->exists ? $fields : $overrides));
            if ($overrides === []) {
                if ($metadata->exists) {
                    $metadata->delete();
                    $this->audit->record($actor, 'seo-metadata.cleared', $entity, ['fields' => $changed]);
                }

                return $entity->setRelation('seoMetadata', null);
            }

            if ($changed !== []) {
                $metadata->save();
                $this->audit->record($actor, 'seo-metadata.updated', $entity, ['fields' => $changed]);
            }

            return $entity->setRelation('seoMetadata', $metadata->setRelation('ogImage', $image));
        });
    }

    private function publicImage(?int $id): ?Media
    {
        if ($id === null) {
            return null;
        }

        return Media::query()->publicImages()->lockForUpdate()->find($id)
            ?? throw ValidationException::withMessages(['og_image_media_id' => 'Выберите публичное изображение из медиатеки.']);
    }
}
