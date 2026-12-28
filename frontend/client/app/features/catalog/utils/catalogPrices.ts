/** Compares decimal price inputs exactly, including values above safe integer cents. */
export function validCatalogPrices(from: string, to: string) {
  if ([from, to].some((value) => value && !/^\d+(?:\.\d{1,2})?$/.test(value)))
    return false
  const cents = (value: string) => {
    const [integer = '', decimal = ''] = value.split('.')
    return BigInt(integer + decimal.padEnd(2, '0'))
  }
  return !from || !to || cents(from) <= cents(to)
}
