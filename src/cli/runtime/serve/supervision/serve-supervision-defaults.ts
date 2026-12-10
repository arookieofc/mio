// Platform defaults and small pure helpers for the supervised-serve loop:
// validation, signal listeners, timers, and promise settling.
export type StopListener = () => void

export function getServeSuperviseValidationError(input: {
  supervise: boolean
  recipeJson: boolean
  platform?: NodeJS.Platform
}): string | null {
  if (!input.supervise) {
    return null
  }
  if ((input.platform ?? process.platform) === 'win32') {
    return '--supervise is not supported on Windows yet. Run `mio serve` under your own service wrapper instead.'
  }
  if (input.recipeJson) {
    return '--recipe-json starts a detached server and returns; it cannot be combined with --supervise.'
  }
  return null
}

export function defaultOnStopSignal(listener: StopListener): () => void {
  const signals: NodeJS.Signals[] =
    process.platform === 'linux' ? ['SIGINT', 'SIGTERM', 'SIGHUP'] : ['SIGINT', 'SIGTERM']
  for (const signal of signals) {
    process.on(signal, listener)
  }
  return () => {
    for (const signal of signals) {
      process.off(signal, listener)
    }
  }
}

export function defaultSetTimer(callback: () => void, ms: number): () => void {
  const timer = setTimeout(callback, ms)
  return () => clearTimeout(timer)
}

export function defaultSetRepeating(callback: () => void, ms: number): () => void {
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
      callback()
      schedule()
    }, ms)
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

export async function settle(run: () => Promise<number>): Promise<PromiseSettledResult<number>> {
  try {
    return { status: 'fulfilled', value: await run() }
  } catch (reason) {
    return { status: 'rejected', reason }
  }
}
