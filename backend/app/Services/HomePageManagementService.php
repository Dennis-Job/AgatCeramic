<?php

namespace App\Services;

use App\Models\HomePage;
use App\Models\Media;
use App\Models\Page;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class HomePageManagementService
{
    public function __construct(private readonly AuditLogService $auditLogService, private readonly PageManagementService $pages) {}

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, array $attributes, string $auditAction = 'home-page.updated'): HomePage
    {
        return DB::transaction(function () use ($actor, $attributes, $auditAction): HomePage {
            $page = HomePage::query()->lockForUpdate()->findOrFail(1);
            $content = $page->content;
            foreach ($attributes as $key => $value) {
                if ($key === 'filters') {
                    continue;
                }
                if ($key === 'hero_slider_id') {
                    if (! is_int($value) && $value !== null) {
                        throw new \LogicException('Validated hero_slider_id must be an integer or null.');
                    }
                    $page->hero_slider_id = $value;
                } else {
                    if ($key === 'header' && is_array($value)) {
                        /** @var array<string, mixed> $storedHeader */
                        $storedHeader = $content['header'];
                        if (! array_key_exists('menu_note', $value) && array_key_exists('menu_note', $storedHeader)) {
                            $value['menu_note'] = $storedHeader['menu_note'];
                        }
                        if (array_key_exists('menu_note', $value)) {
                            $value['menu_note'] ??= '';
                        }
                    }
                    // Historical copyright text is retained for compatibility; the
                    // read projection owns its current, non-editable value.
                    if ($key === 'footer' && is_array($value)) {
                        /** @var array<string, mixed> $storedFooter */
                        $storedFooter = $content['footer'];
                        $value['bottom_left'] = $storedFooter['bottom_left'];
                        // New optional fields survive writes from older clients.
                        foreach (['navigation_links', 'social_links', 'bottom_right_url'] as $field) {
                            if (! array_key_exists($field, $value) && array_key_exists($field, $storedFooter)) {
                                $value[$field] = $storedFooter[$field];
                            }
                        }
                        if (array_key_exists('bottom_right_url', $value)) {
                            $value['bottom_right_url'] ??= '';
                        }
                    }
                    $content = array_replace($content, [$key => $value]);
                }
            }
            $page->setAttribute('content', $content);
            $mediaIds = $page->referencedMediaIds();
            $lockedMediaIds = $mediaIds === [] ? [] : Media::query()->whereIn('id', $mediaIds)->where('kind', 'image')->lockForUpdate()->pluck('id')->all();
            if (count($lockedMediaIds) !== count($mediaIds)) {
                throw ValidationException::withMessages(['image_media_id' => 'Один из выбранных файлов больше недоступен. Обновите страницу и выберите изображение повторно.']);
            }
            $changed = array_keys($page->getDirty());
            $page->save();
            $draft = Page::query()->where('slug', 'home')->lockForUpdate()->firstOrFail();
            $blocks = $draft->blocks;
            foreach ($blocks as &$block) {
                if ($block['type'] === 'hero' && array_key_exists('hero_slider_id', $attributes)) {
                    $block['data'] = ['slider_id' => $page->hero_slider_id];
                } elseif (array_key_exists($block['type'], $attributes)) {
                    $data = $attributes[$block['type']];
                    if (! is_array($data)) {
                        throw new \LogicException('Validated page section must be an object.');
                    }
                    /** @var array<string, mixed> $data */
                    $block['data'] = $data;
                }
            }
            $draft->blocks = $blocks;
            $this->updateSiteLayout($draft, $content, $attributes);
            if (isset($attributes['seo'])) {
                $draft->setAttribute('seo', $attributes['seo']);
            }
            $draft->save();
            $this->pages->syncMedia($draft);
            $this->auditLogService->record($actor, $auditAction, $page, ['fields' => array_keys($attributes), 'columns' => $changed]);

            return $page;
        });
    }

    /**
     * @param  array<string, mixed>  $content
     * @param  array<string, mixed>  $attributes
     */
    private function updateSiteLayout(Page $draft, array $content, array $attributes): void
    {
        $layout = $draft->site_layout ?? ['header' => $content['header'], 'footer' => $content['footer']];
        foreach (['header', 'footer'] as $section) {
            if (array_key_exists($section, $attributes)) {
                $layout[$section] = $content[$section];
            }
        }

        $filters = $attributes['filters'] ?? null;
        if (is_array($filters)) {
            // Older drafts omit the default. Keep the same representation after a reset.
            if ($filters['visible_options_limit'] === null) {
                unset($layout['filters']);
            } else {
                $layout['filters'] = $filters;
            }
        }
        $draft->site_layout = $layout;
    }
}
