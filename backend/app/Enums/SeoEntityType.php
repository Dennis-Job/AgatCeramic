<?php

namespace App\Enums;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;

enum SeoEntityType: string
{
    case Product = 'product';
    case Category = 'category';
    case Brand = 'brand';

    /** @return class-string<Product|Category|Brand> */
    public function model(): string
    {
        return match ($this) {
            self::Product => Product::class,
            self::Category => Category::class,
            self::Brand => Brand::class,
        };
    }

    public function imageRelation(): string
    {
        return match ($this) {
            self::Product => 'primaryImage',
            self::Category => 'image',
            self::Brand => 'logo',
        };
    }
}
