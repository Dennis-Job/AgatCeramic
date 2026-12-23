export const catalogSortOptions = [
  { value: 'name_asc', label: 'Название А–Я' },
  { value: 'name_desc', label: 'Название Я–А' },
  { value: 'price_asc', label: 'Цена по возрастанию' },
  { value: 'price_desc', label: 'Цена по убыванию' },
  { value: 'newest', label: 'Сначала новые' },
]

export function validCatalogSort(value: string | undefined) {
  return catalogSortOptions.some((option) => option.value === value)
    ? value
    : undefined
}
