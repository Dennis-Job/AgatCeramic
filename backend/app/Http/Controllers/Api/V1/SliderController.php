<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\SliderResource;
use App\Models\Slider;
use App\Queries\SeoRedirectQuery;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\Response;

class SliderController extends Controller
{
    public function show(string $slug, SeoRedirectQuery $redirects): SliderResource|Response
    {
        $slider = Slider::query()->where('slug', $slug)->where('is_published', true)->first();
        if ($slider === null) {
            $target = $redirects->resolveSlider($slug);
            abort_if($target === null, 404);

            return response('', 301, ['Location' => $target, 'Cache-Control' => 'no-store']);
        }
        $slider->load(['banners' => static fn (BelongsToMany $query): BelongsToMany => $query->where('is_published', true)]);
        $slider->banners->load('image');

        return new SliderResource($slider);
    }
}
