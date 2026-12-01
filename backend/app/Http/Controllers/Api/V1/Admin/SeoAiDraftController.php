<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\SeoEntityType;
use App\Exceptions\SeoAiGenerationException;
use App\Http\Controllers\Controller;
use App\Http\Responses\ApiErrorResponse;
use App\Services\SeoAiDraftService;
use Illuminate\Http\JsonResponse;

final class SeoAiDraftController extends Controller
{
    public function capability(SeoAiDraftService $drafts): JsonResponse
    {
        return response()->json(['data' => ['available' => $drafts->available()]])
            ->header('Cache-Control', 'no-store');
    }

    public function generate(SeoEntityType $type, string $id, SeoAiDraftService $drafts): JsonResponse
    {
        $entityId = filter_var($id, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        abort_if($entityId === false, 404);

        try {
            $variants = $drafts->generate($type, $entityId);
        } catch (SeoAiGenerationException $exception) {
            $response = $exception->unavailable
                ? ApiErrorResponse::make('seo_ai_unavailable', 'Генерация SEO-черновиков недоступна.', 503)
                : ApiErrorResponse::make('seo_ai_generation_failed', 'Не удалось подготовить SEO-черновики. Повторите попытку.', 502);

            return $response->header('Cache-Control', 'no-store');
        }

        return response()->json(['data' => ['variants' => $variants]])->header('Cache-Control', 'no-store');
    }
}
