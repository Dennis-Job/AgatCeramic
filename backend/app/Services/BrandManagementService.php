<?php

namespace App\Services;

use App\Models\Brand;
use App\Models\Media;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BrandManagementService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly MediaManagementService $mediaService,
        private readonly SeoRedirectHistory $redirects,
    ) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Brand
    {
        return DB::transaction(function () use ($actor, $attributes): Brand {
            $this->lockCover($attributes['cover_id'] ?? null);
            $documentIds = $attributes['document_ids'] ?? [];
            unset($attributes['document_ids']);
            $brand = Brand::query()->create($attributes);
            $brand->documents()->sync($this->documentOrder($documentIds));
            $this->auditLogService->record($actor, 'brand.created', $brand);

            return $brand->load(['logo', 'cover', 'documents']);
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Brand $brand, array $attributes): Brand
    {
        return DB::transaction(function () use ($actor, $brand, $attributes): Brand {
            $brand = Brand::query()->whereKey($brand->id)->lockForUpdate()->firstOrFail();
            $this->lockCover($attributes['cover_id'] ?? null);
            $before = $this->auditLogService->capture($brand);
            $originalImageIds = $this->imageIds($brand);
            $oldPublicSlug = $brand->is_active ? $brand->slug : null;
            $documentIds = $attributes['document_ids'] ?? null;
            unset($attributes['document_ids']);
            $brand->fill($attributes)->save();
            if ($documentIds !== null) {
                $brand->documents()->sync($this->documentOrder($documentIds));
            }
            if ($oldPublicSlug !== null && $oldPublicSlug !== $brand->slug) {
                $this->recordSlugChange($brand, $oldPublicSlug);
            }
            $this->auditLogService->recordUpdated($actor, 'brand.updated', $brand, $before);
            foreach (array_diff($originalImageIds, $this->imageIds($brand)) as $imageId) {
                $this->mediaService->deleteIfUnused($actor, $imageId);
            }

            return $brand->load(['logo', 'cover', 'documents']);
        }, 3);
    }

    public function delete(User $actor, Brand $brand): void
    {
        DB::transaction(function () use ($actor, $brand): void {
            $brand = Brand::query()->whereKey($brand->id)->lockForUpdate()->firstOrFail();
            if ($brand->collections()->exists()) {
                throw ValidationException::withMessages(['brand' => ['A brand with collections cannot be deleted.']]);
            }
            $imageIds = $this->imageIds($brand);
            $this->auditLogService->record($actor, 'brand.deleted', $brand);
            $brand->delete();
            foreach ($imageIds as $imageId) {
                $this->mediaService->deleteIfUnused($actor, $imageId);
            }
        }, 3);
    }

    private function lockCover(mixed $value): void
    {
        if ($value === null) {
            return;
        }

        $id = filter_var($value, FILTER_VALIDATE_INT);
        if ($id === false || Media::query()->publicImages()->lockForUpdate()->find($id) === null) {
            throw ValidationException::withMessages(['cover_id' => 'Выберите публичное изображение из медиатеки.']);
        }
    }

    /** @return array<int, int> */
    private function imageIds(Brand $brand): array
    {
        return array_unique(array_filter([$brand->logo_id, $brand->cover_id]));
    }

    private function recordSlugChange(Brand $brand, string $oldSlug): void
    {
        $this->redirects->record('/brand/'.$oldSlug, $brand);

        // Collection writes lock their brand before changing or moving the collection.
        $collections = $brand->collections()->where('is_active', true)->orderBy('id')->lockForUpdate()->get(['id', 'slug']);
        foreach ($collections as $collection) {
            $this->redirects->record("/collection/{$oldSlug}/{$collection->slug}", $collection);
        }
    }

    /** @return array<int, array{sort_order: int}> */
    private function documentOrder(mixed $ids): array
    {
        if (! is_array($ids)) {
            throw new \InvalidArgumentException('Document IDs must be an array.');
        }
        $ordered = [];
        $position = 0;
        foreach ($ids as $id) {
            if (! is_int($id)) {
                throw new \InvalidArgumentException('Document IDs must be integers.');
            }
            $ordered[$id] = ['sort_order' => $position];
            $position++;
        }

        return $ordered;
    }
}
