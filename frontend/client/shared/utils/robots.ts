export function catalogRobots(value: unknown) {
  switch (value) {
    case 'index,follow':
    case 'index,nofollow':
    case 'noindex,follow':
    case 'noindex,nofollow':
      return value
    default:
      return null
  }
}
