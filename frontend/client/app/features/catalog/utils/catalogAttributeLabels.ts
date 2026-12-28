import type { AttributeFilter, CatalogAttribute } from '../types/catalog'

function attributeDetail(
  filter: AttributeFilter,
  attribute?: CatalogAttribute,
) {
  const values = filter.values
    ?.map(
      (value) =>
        attribute?.options.find((option) => option.value === value)?.label ||
        (attribute?.type === 'boolean'
          ? value === 'true'
            ? 'Да'
            : 'Нет'
          : value),
    )
    .join(', ')
  const bounds = [
    filter.min ? 'от ' + filter.min : '',
    filter.max ? 'до ' + filter.max : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    values ||
    (bounds ? bounds + (attribute?.unit ? ' ' + attribute.unit : '') : '') ||
    filter.text ||
    ''
  )
}

/** Labels depend on metadata; parsing the URL does not. */
export function catalogAttributeChips(
  attributes: Record<string, AttributeFilter> | undefined,
  definitions: CatalogAttribute[],
) {
  if (!attributes)
    return [{ key: 'attributes', id: '', label: 'Характеристики' }]
  return Object.entries(attributes).map(([id, filter]) => {
    const attribute = definitions.find(
      (attribute) => String(attribute.id) === id,
    )
    const detail = attributeDetail(filter, attribute)
    return {
      key: 'attributes',
      id,
      label:
        (attribute?.name || 'Характеристика ' + id) +
        (detail ? ': ' + detail : ''),
    }
  })
}
