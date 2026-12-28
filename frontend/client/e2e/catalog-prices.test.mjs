import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validCatalogPrices } from '../app/features/catalog/utils/catalogPrices.ts'

test('empty price limits, zero and equal decimal boundaries are valid', () => {
  for (const [from, to] of [
    ['', ''],
    ['', '0'],
    ['0', ''],
    ['0', '0.00'],
    ['01.1', '1.10'],
    ['1.09', '1.1'],
  ])
    assert.equal(validCatalogPrices(from, to), true, `${from}–${to}`)
})

test('incomplete, negative and malformed limits prevent automatic application', () => {
  for (const value of ['1.', '.1', '-1', '1.234', 'NaN', '1e2', '1,2', ' ']) {
    assert.equal(validCatalogPrices(value, ''), false, value)
    assert.equal(validCatalogPrices('', value), false, value)
  }
  assert.equal(validCatalogPrices('1.11', '1.1'), false)
})

test('price boundaries compare exact cents beyond Number safe integer range', () => {
  assert.equal(
    validCatalogPrices('900719925474099.92', '900719925474099.93'),
    true,
  )
  assert.equal(
    validCatalogPrices('900719925474099.93', '900719925474099.92'),
    false,
  )
})
