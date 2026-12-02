<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Enums\CatalogSalesDimension;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class CatalogSalesReportRequest extends CalendarMonthRequest
{
    /** @return array{month: list<string>, dimension: list<string|Enum>, page: list<string>} */
    #[\Override]
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'dimension' => ['required', 'string', Rule::enum(CatalogSalesDimension::class)],
            'page' => ['sometimes', 'required', 'integer', 'min:1', 'max:2147483647'],
        ];
    }

    public function dimension(): CatalogSalesDimension
    {
        return CatalogSalesDimension::from($this->safe()->string('dimension')->toString());
    }

    public function page(): int
    {
        return $this->safe()->integer('page', 1);
    }
}
