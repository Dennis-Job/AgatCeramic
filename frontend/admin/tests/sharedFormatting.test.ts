import { expect, test, vi } from 'vitest'
import { moneyCases, phoneCases } from '../../shared/tests/formattingCases'
import { formatMoney } from '../src/utils/formatMoney'
import { formatPhone, normalizePhoneInput } from '../src/utils/phone'
import { currentMoscowMonth, formatMonth } from '../src/utils/month'

test('money display follows the shared contract without losing exact API cents', () => {
  for (const [value, expected] of moneyCases) {
    expect(formatMoney(value), String(value)).toBe(expected)
  }
})

test('phone normalization and legacy display follow the shared contract', () => {
  for (const [value, normalized, displayed] of phoneCases) {
    expect(normalizePhoneInput(value), value).toBe(normalized)
    expect(formatPhone(value), value).toBe(displayed)
  }
  expect(formatPhone(null)).toBe('')
  expect(formatPhone(undefined)).toBe('')
})

test('report months use Moscow midnight, while month labels keep their calendar value', () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-12-31T20:59:59Z'))
    expect(currentMoscowMonth()).toBe('2026-12')
    vi.setSystemTime(new Date('2026-12-31T21:00:00Z'))
    expect(currentMoscowMonth()).toBe('2027-01')
    expect(formatMonth('2027-01')).toBe('январь 2027')
    for (const value of ['', 'bad-date', '0000-01', '2027-13']) {
      expect(formatMonth(value)).toBe('')
    }
  } finally {
    vi.useRealTimers()
  }
})
