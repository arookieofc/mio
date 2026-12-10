const DEFAULT_KEEPALIVE_INTERVAL_MS = 15_000

// Tests override the interval to avoid the full 15-second wait.
function resolveKeepaliveIntervalMs(): number {
  const raw = process.env.MIO_KEEPALIVE_INTERVAL_MS ?? process.env.MIO_HEARTBEAT_INTERVAL_MS
  if (!raw) {
    return DEFAULT_KEEPALIVE_INTERVAL_MS
  }
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_KEEPALIVE_INTERVAL_MS
  }
  return parsed
}

export function startCheckKeepalive(deadlineMs: number | undefined): () => void {
  const startedAt = Date.now()
  const intervalMs = resolveKeepaliveIntervalMs()
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const schedule = (): void => {
    if (stopped) {
      return
    }
    timer = setTimeout(() => {
      timer = null
      if (stopped) {
        return
      }
      const payload = {
        _keepalive: true,
        // Preserve the old marker for scripts migrating to _keepalive.
        _heartbeat: true,
        elapsedMs: Date.now() - startedAt,
        deadlineMs: deadlineMs ?? null
      }
      process.stderr.write(`${JSON.stringify(payload)}\n`)
      schedule()
    }, intervalMs)
    if (typeof timer.unref === 'function') {
      timer.unref()
    }
  }
  schedule()
  return () => {
    stopped = true
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }
}
