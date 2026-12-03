import { GITHUB_READING_TRANSLATION_LIMITS as limits } from '../../../../../shared/github/reading-translation'
import {
  abortSignalReason,
  throwIfSignalAborted
} from '../../../../../shared/concurrency/abort-signal-reason'

type SegmentRequest = {
  text: string
  signal: AbortSignal
  resolve: (translation: string) => void
  reject: (error: unknown) => void
}

type TranslateBatch = (
  segments: string[],
  signal: AbortSignal
) => Promise<{ translations: string[] }>

export class ReadingTranslationQueue {
  private readonly pending: SegmentRequest[] = []
  private running = false

  constructor(private readonly translate: TranslateBatch) {}

  request(segments: string[], signal: AbortSignal): Promise<string[]> {
    throwIfSignalAborted(signal)
    const results = segments.map(
      (text) =>
        new Promise<string>((resolve, reject) => {
          this.pending.push({ text, signal, resolve, reject })
        })
    )
    if (!this.running) {
      this.running = true
      queueMicrotask(() => void this.drain())
    }
    return Promise.all(results)
  }

  private async drain(): Promise<void> {
    try {
      while (this.pending.length > 0) {
        const batch: SegmentRequest[] = []
        let length = 0
        while (this.pending.length > 0 && batch.length < limits.maxSegments) {
          const next = this.pending[0]
          if (
            !next.signal.aborted &&
            batch.length &&
            length + next.text.length > limits.maxTotalChars
          ) {
            break
          }
          this.pending.shift()
          if (next.signal.aborted) {
            next.reject(abortSignalReason(next.signal))
          } else {
            length += next.text.length
            batch.push(next)
          }
        }
        if (batch.length > 0) {
          await this.send(batch)
        }
      }
    } finally {
      this.running = false
    }
  }

  private async send(batch: SegmentRequest[]): Promise<void> {
    const controller = new AbortController()
    const signals = new Set(batch.map((entry) => entry.signal))
    const onAbort = () => {
      if (batch.every((entry) => entry.signal.aborted)) {
        controller.abort()
      }
    }
    for (const signal of signals) {
      signal.addEventListener('abort', onAbort)
    }
    try {
      const { translations } = await this.translate(
        batch.map((entry) => entry.text),
        controller.signal
      )
      if (translations.length !== batch.length) {
        throw new Error('Incomplete translation response')
      }
      for (const [index, entry] of batch.entries()) {
        if (entry.signal.aborted) {
          entry.reject(abortSignalReason(entry.signal))
        } else {
          entry.resolve(translations[index])
        }
      }
    } catch (error) {
      for (const entry of batch) {
        entry.reject(error)
      }
      // A rejected batch should not launch further model calls for the same failed request.
      const remaining = this.pending.splice(0)
      for (const entry of remaining) {
        if (signals.has(entry.signal)) {
          entry.reject(error)
        } else {
          this.pending.push(entry)
        }
      }
    } finally {
      for (const signal of signals) {
        signal.removeEventListener('abort', onAbort)
      }
    }
  }
}
