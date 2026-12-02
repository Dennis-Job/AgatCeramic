<?php

namespace App\Enums;

enum CatalogSalesDimension: string
{
    case Category = 'category';
    case Brand = 'brand';
    case Product = 'product';
}
