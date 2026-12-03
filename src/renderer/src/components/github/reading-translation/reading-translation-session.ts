import {
  getReadingTranslationProvider,
  translateReadingSegments
} from '@/runtime/repository-github/github-reading-translation-client'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { throwIfSignalAborted } from '../../../../../shared/concurrency/abort-signal-reason'
import { ReadingTranslationQueue } from './reading-translation-queue'

export type ReadingProvider = Awaited<ReturnType<typeof getReadingTranslationProvider>>

type ReadingCache = { providerKey?: string; documents: Map<string, string> }
const accountRepositories = new Map<string, ReadingCache>()

function repositoryCache(identity: string | null): ReadingCache {
  const previous = identity ? accountRepositories.get(identity) : undefined
  if (previous) {
    return previous
  }
  const cache: ReadingCache = { documents: new Map() }
  if (identity) {
    if (accountRepositories.size >= 12) {
      const oldest = accountRepositories.keys().next().value
      if (oldest !== undefined) {
        accountRepositories.delete(oldest)
      }
    }
    accountRepositories.set(identity, cache)
  }
  return cache
}

export class ReadingTranslationSession {
  private readonly cache: ReadingCache
  private providerRequest?: Promise<ReadingProvider>
  private queue?: { providerKey: string; language: string; requests: ReadingTranslationQueue }

  constructor(
    private readonly sourceContext: TaskSourceContext | null | undefined,
    cacheIdentity: string | null,
    private readonly ownerTarget?: RuntimeClientTarget
  ) {
    this.cache = repositoryCache(cacheIdentity)
  }

  provider(): Promise<ReadingProvider> {
    this.providerRequest ??= getReadingTranslationProvider(
      this.sourceContext,
      this.ownerTarget
    ).finally(() => {
      this.providerRequest = undefined
    })
    return this.providerRequest
  }

  hasConsent(provider: ReadingProvider): boolean {
    return this.cache.providerKey === provider.providerKey
  }

  allow(provider: ReadingProvider): void {
    this.cache.providerKey = provider.providerKey
  }

  async read(
    source: string,
    targetLanguage: string,
    provider: ReadingProvider,
    signal: AbortSignal
  ): Promise<string> {
    throwIfSignalAborted(signal)
    if (!this.hasConsent(provider)) {
      throw new Error('Translation provider changed')
    }
    const key = JSON.stringify([targetLanguage, provider.providerKey, source])
    const cached = this.cache.documents.get(key)
    if (cached !== undefined) {
      return cached
    }
    const { prepareReadingMarkdown } = await import('./markdown')
    throwIfSignalAborted(signal)
    const document = prepareReadingMarkdown(source)
    if (document.segments.length === 0) {
      return source
    }
    if (
      this.queue?.providerKey !== provider.providerKey ||
      this.queue.language !== targetLanguage
    ) {
      const requests = new ReadingTranslationQueue((segments, batchSignal) =>
        translateReadingSegments(
          this.sourceContext,
          {
            targetLanguage,
            providerKey: provider.providerKey,
            segments
          },
          batchSignal,
          this.ownerTarget
        )
      )
      this.queue = { providerKey: provider.providerKey, language: targetLanguage, requests }
    }
    const values = await this.queue.requests.request(document.segments, signal)
    throwIfSignalAborted(signal)
    const translated = document.restore(values)
    if (source.length + translated.length <= 64_000) {
      if (this.cache.documents.size >= 40) {
        const oldest = this.cache.documents.keys().next().value
        if (oldest !== undefined) {
          this.cache.documents.delete(oldest)
        }
      }
      this.cache.documents.set(key, translated)
    }
    return translated
  }
}
