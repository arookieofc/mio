export function decodeUriComponentOrOriginal(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
