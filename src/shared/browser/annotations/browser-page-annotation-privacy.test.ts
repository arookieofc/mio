import { expect, it } from 'vitest'
import { browserPageAnnotationSchema } from './browser-page-annotation-schema'
import { makeBrowserPageAnnotation as makeAnnotation } from './browser-page-annotation.test-fixture'

it.each([
  ['https://kagi.com/search?token=annotation-secret&q=one', 'https://kagi.com/search?q=one'],
  ['https://example.com/?token=ordinary', 'https://example.com/?token=ordinary']
])('scrubs legacy annotation page metadata before session restore or save: %s', (raw, safe) => {
  const annotation = makeAnnotation('page')
  annotation.payload.page.sanitizedUrl = raw
  annotation.payload.page.title = raw
  annotation.comment = raw
  const restored = browserPageAnnotationSchema.parse(annotation)
  expect(restored.payload.page.sanitizedUrl).toBe(safe)
  expect(restored.payload.page.title).toBe(safe)
  expect(restored.comment).toBe(raw)
})
