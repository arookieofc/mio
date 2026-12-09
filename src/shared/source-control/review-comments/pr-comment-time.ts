export function sourceControlRelativeAge(
  deltaMs: number
): { count: number; unit: 'm' | 'h' | 'd' | 'mo' | 'y' } | null {
  if (deltaMs < 60_000) {
    return null
  }
  const minutes = Math.floor(deltaMs / 60_000)
  if (minutes < 60) {
    return { count: minutes, unit: 'm' }
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return { count: hours, unit: 'h' }
  }
  const days = Math.floor(hours / 24)
  if (days < 30) {
    return { count: days, unit: 'd' }
  }
  const months = Math.floor(days / 30)
  if (months < 12) {
    return { count: months, unit: 'mo' }
  }
  return { count: Math.floor(months / 12), unit: 'y' }
}

export function formatPrCommentRelativeTime(iso: string, nowMs: number): string {
  const timestamp = Date.parse(iso)
  if (Number.isNaN(timestamp)) {
    return ''
  }
  const age = sourceControlRelativeAge(nowMs - timestamp)
  return age ? `${age.count}${age.unit} ago` : 'just now'
}
