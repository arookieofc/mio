import { expect, it } from 'vitest'
import { ReadingTranslationQueue } from './reading-translation-queue'

it('keeps the correct translation for a comment when its batch neighbor is canceled', async () => {
  const started = Promise.withResolvers<AbortSignal>()
  const release = Promise.withResolvers<void>()
  const queue = new ReadingTranslationQueue(async (segments, signal) => {
    started.resolve(signal)
    await release.promise
    return { translations: segments.map((segment) => segment.toUpperCase()) }
  })
  const first = new AbortController()
  const canceled = queue.request(['previous comment'], first.signal)
  const current = queue.request(['current comment'], new AbortController().signal)
  const batch = await started.promise
  first.abort()
  expect(batch.aborted).toBe(false)
  release.resolve()
  await expect(canceled).rejects.toMatchObject({ name: 'AbortError' })
  await expect(current).resolves.toEqual(['CURRENT COMMENT'])
})
