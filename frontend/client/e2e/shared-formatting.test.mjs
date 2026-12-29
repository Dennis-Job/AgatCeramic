import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moneyCases, phoneCases } from '../../shared/tests/formattingCases.ts'
import { formatMoney } from '../app/utils/formatMoney.ts'
import { formatPhone, normalizePhoneInput } from '../app/utils/phone.ts'
import { estimateProductTotal } from '../app/utils/productUnits.ts'

test('SSR money display follows the shared contract without losing exact API cents', () => {
  for (const [value, expected] of moneyCases) {
    assert.equal(formatMoney(value), expected, String(value))
  }
})

test('SSR phone normalization and legacy display follow the shared contract', () => {
  for (const [value, normalized, displayed] of phoneCases) {
    assert.equal(normalizePhoneInput(value), normalized, value)
    assert.equal(formatPhone(value), displayed, value)
  }
  assert.equal(formatPhone(null), '')
  assert.equal(formatPhone(undefined), '')
})

test('display formatting leaves exact totals and integer quantity validation intact', () => {
  const price = '900719925474099.93'
  assert.equal(estimateProductTotal(price, 2), '1801439850948199.86')
  assert.equal(
    formatMoney(estimateProductTotal(price, 2)),
    '1\u00a0801\u00a0439\u00a0850\u00a0948\u00a0199,86\u00a0₽',
  )
  for (const quantity of [0, -1, 1.5, 10000, NaN, Infinity]) {
    assert.equal(estimateProductTotal(price, quantity), null)
  }
  assert.equal(estimateProductTotal('0.01', 9999), '99.99')
})
