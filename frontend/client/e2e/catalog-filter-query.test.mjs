import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  catalogDraftFromQuery,
  catalogQueryFromDraft,
  parseCatalogAttributes,
  removeCatalogFilter,
  serializeCatalogAttributes,
} from '../app/features/catalog/utils/catalogFilterQuery.ts'
import { catalogAttributeChips } from '../app/features/catalog/utils/catalogAttributeLabels.ts'

const definitions = [
  {
    id: 1,
    name: 'Цвет',
    type: 'multiselect',
    options: [{ value: 'gray', label: 'Серый' }],
  },
  { id: 2, name: 'Морозостойкость', type: 'boolean', options: [] },
  { id: 3, name: 'Длина', type: 'integer', unit: 'мм', options: [] },
  { id: 4, name: 'Дата выпуска', type: 'date', options: [] },
  { id: 5, name: 'Описание', type: 'text', options: [] },
]

test('URL → draft → URL → labels keeps exact values, booleans, zeros, dates and legacy filters', () => {
  const attributes = {
    1: { values: ['gray', 'unlisted', '0'] },
    2: { values: ['true', 'false'] },
    3: { min: '0', max: '600' },
    4: { min: '2026-01-01', max: '2026-12-31' },
    5: { text: 'матовая %_' },
  }
  const query = {
    category: 'tile',
    brand: 'atlas',
    collection: '0',
    price_from: '0',
    price_to: '100.50',
    in_stock: '1',
    is_on_sale: '1',
    sort: 'price_desc',
    page: '3',
    attributes: JSON.stringify(attributes),
  }
  const snapshot = structuredClone(query)
  const draft = catalogDraftFromQuery(query)
  assert.deepEqual(draft.attributes, attributes)
  const applied = catalogQueryFromDraft(draft, query)
  const { page: _page, ...expected } = query
  assert.deepEqual(applied, expected)
  assert.deepEqual(
    catalogAttributeChips(
      parseCatalogAttributes(applied.attributes),
      definitions,
    ),
    [
      { key: 'attributes', id: '1', label: 'Цвет: Серый, unlisted, 0' },
      { key: 'attributes', id: '2', label: 'Морозостойкость: Да, Нет' },
      { key: 'attributes', id: '3', label: 'Длина: от 0 до 600 мм' },
      {
        key: 'attributes',
        id: '4',
        label: 'Дата выпуска: от 2026-01-01 до 2026-12-31',
      },
      { key: 'attributes', id: '5', label: 'Описание: матовая %_' },
    ],
  )
  assert.deepEqual(query, snapshot)
})

test('exact date, decimal, numeric and text choices remain string values', () => {
  for (const value of ['0', '0.00', '-1.25', '2026-12-28', '  камень  ']) {
    const raw = JSON.stringify({ 3: { values: [value] } })
    const draft = catalogDraftFromQuery({ attributes: raw })
    const query = catalogQueryFromDraft(draft, {})
    assert.equal(query.attributes, raw)
    assert.equal(
      catalogAttributeChips(parseCatalogAttributes(raw), definitions)[0].label,
      'Длина: ' + value,
    )
  }
})

test('empty controls disappear only on Apply; string zero survives trimming', () => {
  const query = {
    attributes: JSON.stringify({
      1: { values: [] },
      2: { min: ' ', max: '', text: '\n' },
      3: { min: ' 0 ', max: ' 10 ' },
      5: { text: ' матовая ' },
    }),
  }
  const draft = catalogDraftFromQuery(query)
  draft.brand = ' '
  draft.price_from = ' 0 '
  draft.price_to = ' '
  const snapshot = structuredClone(draft)
  assert.deepEqual(catalogQueryFromDraft(draft, {}), {
    price_from: '0',
    attributes: JSON.stringify({
      3: { min: '0', max: '10' },
      5: { text: 'матовая' },
    }),
  })
  assert.equal(
    serializeCatalogAttributes({ 1: {}, 2: { values: [] } }),
    undefined,
  )
  assert.deepEqual(draft, snapshot)
})

test('removing attributes resets page and preserves explicit stock=0, sort and remaining filters', () => {
  const query = {
    in_stock: '0',
    is_on_sale: '0',
    sort: 'newest',
    page: '2',
    category: 'tile',
    price_from: '0',
    attributes: JSON.stringify({ 1: { values: ['gray'] }, 3: { min: '0' } }),
  }
  const original = structuredClone(query)
  const next = removeCatalogFilter(query, 'attributes', '1')
  assert.deepEqual(next, {
    in_stock: '0',
    is_on_sale: '0',
    sort: 'newest',
    category: 'tile',
    price_from: '0',
    attributes: JSON.stringify({ 3: { min: '0' } }),
  })
  assert.deepEqual(removeCatalogFilter(next, 'attributes', '3'), {
    in_stock: '0',
    is_on_sale: '0',
    sort: 'newest',
    category: 'tile',
    price_from: '0',
  })
  assert.deepEqual(query, original)
  assert.equal(catalogDraftFromQuery(query).in_stock, false)
  // An unchecked stock control is canonically omitted on Apply (0 has no constraint).
  assert.equal(
    catalogQueryFromDraft(catalogDraftFromQuery(query), query).in_stock,
    undefined,
  )
})

test('removing category or brand clears dependent filters only', () => {
  const query = {
    category: 'tile',
    brand: 'atlas',
    collection: '7',
    attributes: '{"1":{"values":["gray"]}}',
    sort: 'price_asc',
    page: '2',
  }
  assert.deepEqual(removeCatalogFilter(query, 'category'), {
    brand: 'atlas',
    sort: 'price_asc',
  })
  assert.deepEqual(removeCatalogFilter(query, 'brand'), {
    category: 'tile',
    attributes: query.attributes,
    sort: 'price_asc',
  })
})

test('malformed JSON and non-object roots yield a safe draft without rewriting the input', () => {
  for (const raw of ['{broken', 'null', '[]', '"text"', 'false', '0']) {
    const query = { attributes: raw, sort: 'price_desc', page: '2' }
    assert.equal(parseCatalogAttributes(raw), undefined)
    assert.deepEqual(catalogDraftFromQuery(query).attributes, {})
    assert.deepEqual(catalogAttributeChips(parseCatalogAttributes(raw), []), [
      { key: 'attributes', id: '', label: 'Характеристики' },
    ])
    assert.deepEqual(query, { attributes: raw, sort: 'price_desc', page: '2' })
  }
})

test('nested and non-string JSON values are never coerced to filter values', () => {
  const raw = JSON.stringify({
    1: { values: ['gray', { nested: true }], text: { nested: 'text' } },
    2: { values: [true, false] },
    3: { min: 0, max: ['10'] },
    4: [],
    5: null,
    6: 'invalid',
    7: { values: ['0'], unknown: { nested: true } },
  })
  assert.deepEqual(parseCatalogAttributes(raw), {
    1: {},
    2: {},
    3: {},
    7: { values: ['0'] },
  })
  assert.equal(
    catalogDraftFromQuery({ attributes: raw }).attributes[3].min,
    undefined,
  )
  assert.equal(
    serializeCatalogAttributes(parseCatalogAttributes(raw)),
    '{"7":{"values":["0"]}}',
  )
})

test('labels resolve metadata separately with unknown ids and dictionary boolean options', () => {
  const attributes = {
    1: { values: ['gray'] },
    2: { values: ['false'] },
    99: { text: '0' },
  }
  assert.deepEqual(catalogAttributeChips(attributes, []), [
    { key: 'attributes', id: '1', label: 'Характеристика 1: gray' },
    { key: 'attributes', id: '2', label: 'Характеристика 2: false' },
    { key: 'attributes', id: '99', label: 'Характеристика 99: 0' },
  ])
  assert.equal(
    catalogAttributeChips(attributes, [
      ...definitions,
      {
        id: 2,
        name: 'Морозостойкость',
        type: 'boolean',
        options: [{ value: 'false', label: 'Не требуется' }],
      },
    ])[1].label,
    'Морозостойкость: Нет',
  )
  assert.equal(
    catalogAttributeChips({ 2: { values: ['false'] } }, [
      {
        id: 2,
        name: 'Морозостойкость',
        type: 'boolean',
        options: [{ value: 'false', label: 'Не требуется' }],
      },
    ])[0].label,
    'Морозостойкость: Не требуется',
  )
})

test('Apply retains every allowed sort and drops invalid sorts and pagination', () => {
  for (const sort of [
    'name_asc',
    'name_desc',
    'price_asc',
    'price_desc',
    'newest',
  ]) {
    assert.deepEqual(
      catalogQueryFromDraft(catalogDraftFromQuery({}), { sort, page: '2' }),
      { sort },
    )
  }
  assert.deepEqual(
    catalogQueryFromDraft(catalogDraftFromQuery({}), {
      sort: 'invalid',
      page: '2',
    }),
    {},
  )
})
