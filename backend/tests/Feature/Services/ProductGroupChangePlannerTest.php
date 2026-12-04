<?php

namespace Tests\Feature\Services;

use App\Models\Attribute;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductGroup;
use App\Services\ProductGroupChangePlanner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use Tests\TestCase;

class ProductGroupChangePlannerTest extends TestCase
{
    use RefreshDatabase;

    #[RunInSeparateProcess]
    public function test_duplicate_keys_at_workbook_limit_do_not_expand_the_same_composition_repeatedly(): void
    {
        ini_set('memory_limit', '128M');
        $rows = array_fill(0, 5000, $this->row(2, 'Создать', 'DUP'));
        $members = [];
        foreach (range(1, 5000) as $index) {
            $members[] = ['sku' => 'SKU-'.$index, 'row' => $index + 1];
        }
        $errors = [];
        $changes = app(ProductGroupChangePlanner::class)->build($rows, ['DUP' => $members], $errors);

        $this->assertSame([], $changes);
        $this->assertCount(5000, $errors);
        $this->assertSame(['Укажите от одной до двадцати неповторяющихся осей.'], $errors[0]['messages']);
        $this->assertSame(['Ключ группы повторяется на листе «Группы».'], $errors[4999]['messages']);
    }

    public function test_update_selects_grow_only_at_unique_code_and_sku_batch_boundaries(): void
    {
        $axis = Attribute::factory()->create(['name' => 'Цвет', 'type' => 'string']);
        $category = Category::factory()->create();
        $products = Product::factory()->count(1002)->sequence(fn ($sequence) => ['sku' => 'SKU-'.$sequence->index])
            ->create(['category_id' => $category->id, 'brand_id' => null]);
        $groups = ProductGroup::factory()->count(501)->sequence(fn ($sequence) => ['code' => 'GROUP-'.$sequence->index])->create();
        $rows = $members = [];
        foreach ($groups as $index => $group) {
            $rows[] = $this->row($index + 2, 'Изменить', $group->code, ['axes' => [$axis->name]]);
            $members[$group->code] = [
                ['sku' => $products[$index * 2]->sku, 'row' => $index * 2 + 2],
                ['sku' => $products[$index * 2 + 1]->sku, 'row' => $index * 2 + 3],
            ];
        }

        $planner = app(ProductGroupChangePlanner::class);
        // Hand-counted: one attribute SELECT, code batches of 500, SKU batches of 500.
        foreach ([1 => 3, 25 => 3, 250 => 3, 251 => 4, 500 => 4, 501 => 6] as $count => $expected) {
            $errors = [];
            DB::enableQueryLog();
            DB::flushQueryLog();
            try {
                $changes = $planner->build(array_slice($rows, 0, $count), $members, $errors);
                $queries = DB::getQueryLog();
            } finally {
                DB::disableQueryLog();
                DB::flushQueryLog();
            }
            $this->assertSame([], $errors);
            $this->assertCount($count, $changes);
            $this->assertSame($groups[$count - 1]->id, $changes[$count - 1]['group_id']);
            $this->assertSame([$products[$count * 2 - 2]->id, $products[$count * 2 - 1]->id], $changes[$count - 1]['product_ids']);
            $this->assertCount($expected, $queries, "SELECT budget for {$count} updates");
            foreach ($queries as $query) {
                $this->assertStringStartsWith('select ', strtolower($query['query']));
                $this->assertLessThanOrEqual(500, count($query['bindings']));
                $this->assertStringNotContainsString('select *', strtolower($query['query']));
            }
        }
    }

    public function test_repeated_codes_and_skus_are_loaded_once_and_cross_group_errors_keep_their_order(): void
    {
        $axis = Attribute::factory()->create(['name' => 'Цвет', 'type' => 'string']);
        $category = Category::factory()->create();
        $first = Product::factory()->create(['sku' => '123', 'category_id' => $category->id, 'brand_id' => null]);
        $second = Product::factory()->create(['sku' => '00123', 'category_id' => $category->id, 'brand_id' => null]);
        $group = ProductGroup::factory()->create(['code' => '123']);
        $rows = $members = [];
        foreach (range(1, 501) as $index) {
            $key = 'KEY-'.$index;
            $rows[] = $this->row($index + 1, 'Изменить', $key, ['source' => '123', 'axes' => [$axis->name]]);
            $members[$key] = [['sku' => '00123', 'row' => 2], ['sku' => '123', 'row' => 3]];
        }
        DB::enableQueryLog();
        DB::flushQueryLog();
        $errors = [];
        try {
            $changes = app(ProductGroupChangePlanner::class)->build($rows, $members, $errors);
            $queries = DB::getQueryLog();
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
        $this->assertCount(3, $queries);
        $this->assertCount(501, $changes);
        $this->assertSame($group->id, $changes[500]['group_id']);
        $this->assertSame([$second->id, $first->id], $changes[500]['product_ids']);
        $this->assertCount(1000, $errors);
        $this->assertSame([
            ['sheet' => 'Состав', 'row' => '—', 'name' => (string) $second->id, 'messages' => ['SKU включён в состав нескольких итоговых групп.'], 'values' => []],
            ['sheet' => 'Состав', 'row' => '—', 'name' => (string) $first->id, 'messages' => ['SKU включён в состав нескольких итоговых групп.'], 'values' => []],
        ], array_slice($errors, 0, 2));
    }

    public function test_row_errors_preserve_priority_order_and_existing_reader_errors(): void
    {
        $axis = Attribute::factory()->create(['name' => 'Цвет', 'type' => 'string']);
        $group = ProductGroup::factory()->create(['code' => '00123']);
        $rows = [
            $this->row(2, '???', 'BAD'),
            $this->row(3, 'Не изменять', 'IGNORED'),
            $this->row(4, 'Создать', ''),
            $this->row(5, 'Изменить', 'MISSING', ['source' => 'UNKNOWN', 'code' => '!']),
            $this->row(6, 'Расформировать', 'OTHER', ['source' => 'UNKNOWN']),
            $this->row(7, 'Создать', 'MISSING'),
            $this->row(8, 'Создать', 'INVALID', ['code' => '!', 'name' => '']),
            $this->row(9, 'Создать', 'AXIS', ['code' => 'RESERVED', 'axes' => ['Неизвестная ось']]),
            $this->row(10, 'Создать', 'DUPLICATE', ['code' => 'RESERVED']),
            $this->row(11, 'Создать', 'REPEAT', ['axes' => [$axis->name]]),
            $this->row(12, 'Создать', 'SKU', ['axes' => [$axis->name]]),
            $this->row(13, 'Создать', 'ROLES', ['axes' => [$axis->name], 'individuals' => [$axis->name]]),
            $this->row(14, 'Расформировать', '00123', ['code' => '!', 'name' => '']),
        ];
        $readerError = ['sheet' => 'Состав', 'row' => 2, 'name' => null, 'messages' => ['Укажите ключ группы и SKU.'], 'values' => []];
        $errors = [$readerError];
        $changes = app(ProductGroupChangePlanner::class)->build($rows, [
            'REPEAT' => [['sku' => 'UNKNOWN', 'row' => 3], ['sku' => 'UNKNOWN', 'row' => 4]],
            'SKU' => [['sku' => 'UNKNOWN', 'row' => 5], ['sku' => 'OTHER', 'row' => 6]],
        ], $errors);

        $this->assertSame([['action' => 'disband', 'group_id' => $group->id]], $changes);
        $this->assertSame($readerError, $errors[0]);
        $this->assertSame([2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], array_column(array_slice($errors, 1), 'row'));
        $this->assertSame([
            ['Выберите действие: «Не изменять», «Создать», «Изменить» или «Расформировать».'],
            ['Укажите ключ группы.'],
            ['Группа с исходным кодом «UNKNOWN» не найдена.'],
            ['Группа с исходным кодом «UNKNOWN» не найдена.'],
            ['Ключ группы повторяется на листе «Группы».'],
            ['Укажите код группы латиницей, цифрами, точкой, дефисом или подчёркиванием.'],
            ['Выберите ось из выпадающего списка шаблона.'],
            ['Итоговый код группы повторяется в файле.'],
            ['SKU не должен повторяться в составе одной группы.'],
            ['Один или несколько SKU из состава не найдены.'],
            ['Индивидуальные характеристики не должны повторяться или совпадать с осями выбора.'],
        ], array_column(array_slice($errors, 1), 'messages'));
        $this->assertSame($rows[3], $errors[3]['values']);
    }

    public function test_choices_legacy_roles_and_product_order_survive_reference_preparation(): void
    {
        $axis = Attribute::factory()->create(['name' => 'Тон', 'type' => 'string']);
        $text = Attribute::factory()->create(['name' => 'тон', 'type' => 'text']);
        Attribute::factory()->create(['name' => 'Коллекция', 'slug' => 'kollektsiya', 'type' => 'string']);
        $category = Category::factory()->create();
        $products = Product::factory()->count(4)->create(['category_id' => $category->id, 'brand_id' => null]);
        $rows = [
            $this->row(2, 'Создать', 'LEGACY', ['axes' => ['Тон']]),
            $this->row(3, 'Создать', 'CURRENT', ['axes' => [$axis->id.': Тон'], 'individuals' => ["тон (ID {$text->id})"]]),
        ];
        $members = [
            'LEGACY' => [['sku' => $products[1]->sku, 'row' => 2], ['sku' => $products[0]->sku, 'row' => 3]],
            'CURRENT' => [['sku' => $products[3]->sku, 'row' => 4], ['sku' => $products[2]->sku, 'row' => 5]],
        ];
        $errors = [];
        $changes = app(ProductGroupChangePlanner::class)->build($rows, $members, $errors);
        $this->assertSame([], $errors);
        $this->assertSame([
            ['action' => 'create', 'group_id' => null, 'code' => 'LEGACY', 'name' => 'Название', 'axis_attribute_ids' => [$axis->id], 'product_ids' => [$products[1]->id, $products[0]->id]],
            ['action' => 'create', 'group_id' => null, 'code' => 'CURRENT', 'name' => 'Название', 'axis_attribute_ids' => [$axis->id], 'product_ids' => [$products[3]->id, $products[2]->id], 'individual_attribute_ids' => [$text->id]],
        ], $changes);
    }

    public function test_reusing_planner_refreshes_missing_and_changed_reference_data(): void
    {
        $axis = Attribute::factory()->create(['name' => 'Цвет', 'type' => 'string']);
        $rows = [$this->row(2, 'Изменить', 'NEW', ['axes' => [$axis->name]])];
        $members = ['NEW' => [['sku' => 'NEW-1', 'row' => 2], ['sku' => 'NEW-2', 'row' => 3]]];
        $planner = app(ProductGroupChangePlanner::class);
        $errors = [];
        $this->assertSame([], $planner->build($rows, $members, $errors));
        $this->assertSame(['Группа с исходным кодом «NEW» не найдена.'], $errors[0]['messages']);
        $group = ProductGroup::factory()->create(['code' => 'NEW']);
        $category = Category::factory()->create();
        $products = Product::factory()->count(2)->sequence(['sku' => 'NEW-1'], ['sku' => 'NEW-2'])->create(['category_id' => $category->id, 'brand_id' => null]);
        $errors = [];
        $changes = $planner->build($rows, $members, $errors);
        $this->assertSame([], $errors);
        $this->assertSame($group->id, $changes[0]['group_id']);
        $this->assertSame($products->modelKeys(), $changes[0]['product_ids']);
        $products[1]->delete();
        $errors = [];
        $this->assertSame([], $planner->build($rows, $members, $errors));
        $this->assertSame(['Один или несколько SKU из состава не найдены.'], $errors[0]['messages']);
    }

    public function test_ignored_rows_do_not_read_unneeded_groups_or_products(): void
    {
        DB::enableQueryLog();
        DB::flushQueryLog();
        $errors = [];
        try {
            $changes = app(ProductGroupChangePlanner::class)->build([
                $this->row(2, 'Не изменять', 'IGNORED'),
            ], ['IGNORED' => [['sku' => 'MISSING', 'row' => 2]]], $errors);
            $queries = DB::getQueryLog();
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
        $this->assertSame([], $changes);
        $this->assertSame([], $errors);
        $this->assertCount(1, $queries);
    }

    private function row(int $number, string $action, string $key, array $overrides = []): array
    {
        return array_replace(['row' => $number, 'action' => $action, 'key' => $key, 'source' => '', 'code' => $key, 'name' => 'Название', 'axes' => []], $overrides);
    }
}
