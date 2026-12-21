<?php

namespace App\Http\Resources;

use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/** @extends ApiResource<Store> */
class StoreResource extends ApiResource
{
    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        $image = $this->image?->disk === 'public' ? $this->image : null;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'address' => $this->address,
            'phone' => $this->phone,
            'is_published' => $this->is_published,
            'image_media_id' => $this->image_media_id,
            'image_url' => $image !== null ? Storage::disk('public')->url($image->path) : null,
            'image_alt' => $image?->alt,
            'map_embeds' => (object) ($this->map_embeds ?? []),
            'working_hours' => StoreWorkingHourResource::collection($this->whenLoaded('workingHours')),
            'created_at' => $this->created_at?->toAtomString(),
            'updated_at' => $this->updated_at?->toAtomString(),
        ];
    }
}
