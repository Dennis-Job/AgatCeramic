const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  useGrouping: true,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Display-only formatting; keep API values and editable amounts unchanged. */
export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') {
    if (!value.trim()) return '—'
    const exact = /^(-?\d+)\.(\d{2})$/.exec(value)
    if (exact) {
      const whole = BigInt(exact[1]!)
      // BigInt keeps the rubles exact. Use -0 to retain the sign on sub-ruble values.
      const signedWhole = whole === 0n && value.startsWith('-') ? -0 : whole
      return rubles
        .formatToParts(signedWhole)
        .map((part) => (part.type === 'fraction' ? exact[2] : part.value))
        .join('')
    }
  }
  const amount = Number(value)
  return Number.isFinite(amount) ? rubles.format(amount) : '—'
}
