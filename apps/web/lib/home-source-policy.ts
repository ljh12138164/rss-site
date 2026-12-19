// Editorial homepage policy only: the source remains available in the social section and its own feed.
export function isHomeEditorialSource(source: string): boolean {
  return source !== 'toutiao'
}
