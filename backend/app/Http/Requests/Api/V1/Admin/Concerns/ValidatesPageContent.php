<?php

namespace App\Http\Requests\Api\V1\Admin\Concerns;

use App\Http\Requests\Api\V1\Admin\UpdateHomePageRequest;
use App\Rules\RichTextContentRule;
use App\Rules\SafeSiteUrl;
use App\Support\PageBlocks;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

trait ValidatesPageContent
{
    #[\Override]
    protected function prepareForValidation(): void
    {
        $input = $this->all();
        $fields = ['body', 'seo.description', 'seo.og_title', 'seo.og_description', 'intro.image_alt'];
        $blocks = $this->input('blocks', []);
        $rawPayload = $this->isJson() ? json_decode($this->getContent(), true) : null;
        foreach (is_array($blocks) ? $blocks : [] as $index => $block) {
            $type = is_array($block) ? ($block['type'] ?? null) : null;
            if (in_array($type, ['text', 'catalog'], true)) {
                $fields[] = 'blocks.'.$index.'.data.'.($type === 'text' ? 'body' : 'description');
            }
            $data = is_array($block) ? ($block['data'] ?? null) : null;
            $dataPath = 'blocks.'.$index.'.data';
            $rawData = Arr::get(is_array($rawPayload) ? $rawPayload : [], $dataPath);
            if ($type === 'text' && is_array($rawData) && array_key_exists('content', $rawData)) {
                // TrimStrings would remove spaces at the boundaries of formatted spans.
                Arr::set($input, $dataPath.'.content', $rawData['content']);
            }
            if ($type === 'accordion' && is_array($data)) {
                $fields[] = $dataPath.'.title';
                $items = $data['items'] ?? null;
                foreach (is_array($items) ? array_keys($items) : [] as $itemIndex) {
                    $contentPath = $dataPath.'.items.'.$itemIndex.'.content';
                    if (is_array($rawPayload) && Arr::has($rawPayload, $contentPath)) {
                        Arr::set($input, $contentPath, Arr::get($rawPayload, $contentPath));
                    }
                }
            }
            if ($type === 'catalog' && is_array($data)) {
                $fields = [...$fields, ...$this->catalogCardTextPaths($index, $data['tabs'] ?? null)];
            }
            if (in_array($type, ['materials', 'categories'], true) && is_array($data) && is_array($data['items'] ?? null)) {
                $field = $type === 'materials' ? 'short_description' : 'description';
                foreach (array_keys($data['items']) as $itemIndex) {
                    $fields[] = 'blocks.'.$index.'.data.items.'.$itemIndex.'.'.$field;
                }
            }
        }
        // Restore optional text converted to null by Laravel's request middleware.
        // Missing fields must stay missing so presence validation still applies.
        foreach ($fields as $field) {
            if (Arr::has($input, $field) && Arr::get($input, $field) === null) {
                Arr::set($input, $field, '');
            }
        }
        $this->replace($input);
    }

    /** @return list<string> */
    private function catalogCardTextPaths(int|string $block, mixed $tabs): array
    {
        $paths = [];
        foreach (is_array($tabs) ? $tabs : [] as $tabIndex => $tab) {
            $items = is_array($tab) ? ($tab['items'] ?? null) : null;
            foreach (is_array($items) ? array_keys($items) : [] as $itemIndex) {
                $prefix = 'blocks.'.$block.'.data.tabs.'.$tabIndex.'.items.'.$itemIndex;
                foreach (['price', 'image_url', 'image_alt'] as $field) {
                    $paths[] = $prefix.'.'.$field;
                }
            }
        }

        return $paths;
    }

    /** @return array<string, list<mixed>> */
    private function contentRules(): array
    {
        $rules = [
            'is_indexable' => ['sometimes', 'required', 'boolean'],
            'intro' => ['sometimes', 'nullable', 'array:image_url,image_media_id,image_alt', 'required_array_keys:image_url,image_media_id,image_alt'],
            'intro.image_url' => ['nullable', 'string', 'max:2048', new SafeSiteUrl],
            'intro.image_media_id' => ['nullable', 'integer', Rule::exists('media', 'id')->where('kind', 'image')->where('disk', 'public')],
            'intro.image_alt' => ['string', 'max:1000'],
            'blocks' => ['sometimes', 'present', 'array', 'max:40', 'list'],
            'blocks.*' => ['required', 'array:id,type,enabled,data'],
            'blocks.*.id' => ['required', 'string', 'max:64', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', 'distinct'],
            'blocks.*.type' => ['required', Rule::in(PageBlocks::TYPES)],
            'blocks.*.enabled' => ['required', 'boolean'],
            'blocks.*.data' => ['present', 'array'],
            'seo' => ['sometimes', 'required', 'array:title,description,og_title,og_description,og_image_url,og_image_media_id'],
            'seo.title' => ['required_with:seo', 'string', 'max:255'],
            'seo.description' => ['present_with:seo', 'string', 'max:2000'],
            'seo.og_title' => ['present_with:seo', 'string', 'max:255'],
            'seo.og_description' => ['present_with:seo', 'string', 'max:2000'],
            'seo.og_image_url' => ['nullable', 'string', 'max:2048', new SafeSiteUrl],
            'seo.og_image_media_id' => ['nullable', 'integer', Rule::exists('media', 'id')->where('kind', 'image')->where('disk', 'public')],
        ];
        $blocks = $this->input('blocks', []);
        if (! is_array($blocks)) {
            return $rules;
        }
        $homeRules = (new UpdateHomePageRequest)->rules();
        foreach ($blocks as $index => $block) {
            if (! is_array($block) || ! is_string($block['type'] ?? null)) {
                continue;
            }
            $type = $block['type'];
            $prefix = 'blocks.'.$index.'.data';
            if ($type === 'hero') {
                $rules[$prefix] = ['required', 'array:slider_id'];
                $rules[$prefix.'.slider_id'] = ['present', 'nullable', 'integer', Rule::exists('sliders', 'id')];
            } elseif ($type === 'catalog') {
                $rules += $this->catalogRules($prefix);
            } elseif ($type === 'accordion') {
                $rules += $this->accordionRules($prefix);
            } elseif (in_array($type, ['text', 'stores'], true)) {
                $keys = $type === 'text' ? 'title,body,content' : 'title';
                $rules[$prefix] = ['required', 'array:'.$keys];
                $rules[$prefix.'.title'] = ['required', 'string', 'max:255'];
                if ($type === 'text') {
                    $rules[$prefix.'.body'] = ['present', 'string', 'max:100000'];
                    $rules[$prefix.'.content'] = [
                        'bail',
                        'nullable',
                        Rule::requiredIf($this->input($prefix.'.content') !== null),
                        'array',
                        new RichTextContentRule(requireText: false, maxTextLength: 100000),
                    ];
                }
            } else {
                foreach ($homeRules as $field => $fieldRules) {
                    if ($field !== $type && ! str_starts_with($field, $type.'.')) {
                        continue;
                    }
                    $rules[preg_replace('/^'.preg_quote($type, '/').'/', $prefix, $field)] = array_map(
                        static fn (mixed $rule): mixed => is_string($rule) ? str_replace(['required_with:'.$type, 'present_with:'.$type], ['required_with:'.$prefix, 'present_with:'.$prefix], $rule) : $rule,
                        $fieldRules,
                    );
                }
                $rules[$prefix] = array_values(array_filter($rules[$prefix] ?? [], static fn (mixed $rule): bool => $rule !== 'sometimes'));
            }
        }

        return $rules;
    }

    /** @return array<string, list<mixed>> */
    private function accordionRules(string $prefix): array
    {
        $item = $prefix.'.items.*';

        return [
            $prefix => ['required', 'array:title,items'],
            $prefix.'.title' => ['present', 'string', 'max:255'],
            $prefix.'.items' => ['required', 'array', 'list', 'min:1', 'max:20'],
            $item => ['required', 'array:id,title,content'],
            $item.'.id' => ['required', 'uuid', 'distinct:strict'],
            $item.'.title' => ['required', 'string', 'max:255'],
            $item.'.content' => ['bail', 'required', 'array', new RichTextContentRule(maxTextLength: 100000)],
        ];
    }

    /** @return array<string, list<mixed>> */
    private function catalogRules(string $prefix): array
    {
        $tab = $prefix.'.tabs.*';
        $card = $tab.'.items.*';
        $id = ['required', 'uuid', 'distinct:strict'];
        $requiredTitle = ['required', 'string', 'max:255'];

        return [
            $prefix => ['required', 'array:title,description,tabs'],
            $prefix.'.title' => $requiredTitle,
            $prefix.'.description' => ['present', 'string', 'max:100000'],
            $prefix.'.tabs' => ['sometimes', 'array', 'list'],
            $tab => ['required', 'array:id,title,items'],
            $tab.'.id' => $id,
            $tab.'.title' => $requiredTitle,
            $tab.'.items' => ['present', 'array', 'list', 'max:9'],
            $card => ['required', 'array:id,name,price,image_url,image_media_id,image_alt,product_id'],
            $card.'.id' => $id,
            $card.'.name' => ['required_without:'.$card.'.product_id', 'string', 'max:255'],
            $card.'.price' => ['sometimes', 'string', 'max:255'],
            $card.'.image_url' => ['sometimes', 'string', 'max:2048', new SafeSiteUrl],
            $card.'.image_media_id' => ['sometimes', 'nullable', 'integer:strict', Rule::exists('media', 'id')->where('kind', 'image')->where('disk', 'public')],
            $card.'.image_alt' => ['sometimes', 'string', 'max:1000'],
            $card.'.product_id' => ['sometimes', 'nullable', 'integer:strict', 'min:1'],
        ];
    }

    /** @return list<\Closure(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            foreach (array_diff(array_keys($this->all()), ['title', 'slug', 'body', 'is_published', 'is_indexable', 'blocks', 'seo', 'intro']) as $key) {
                $validator->errors()->add((string) $key, 'Неизвестное поле страницы.');
            }
            $seen = [];
            $blocks = $this->input('blocks', []);
            foreach (is_array($blocks) ? $blocks : [] as $index => $block) {
                $type = is_array($block) ? ($block['type'] ?? null) : null;
                if (! is_string($type) || in_array($type, PageBlocks::REPEATABLE_TYPES, true)) {
                    continue;
                }
                if (in_array($type, $seen, true)) {
                    $validator->errors()->add('blocks.'.$index.'.type', 'Этот тип блока может использоваться на странице один раз.');
                }
                $seen[] = $type;
            }
        }];
    }
}
