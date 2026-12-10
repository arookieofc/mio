export type RateLimitBucketTone = 'ok' | 'warn' | 'crit'

export function rateLimitBucketTone(remaining: number, limit: number): RateLimitBucketTone {
  if (limit <= 0) {
    return 'ok'
  }
  const pct = remaining / limit
  if (pct < 0.1) {
    return 'crit'
  }
  if (pct < 0.25) {
    return 'warn'
  }
  return 'ok'
}
