import { expect, it } from 'vitest'
import {
  acquireWebviewsDragPassthrough,
  isWebviewDragPassthroughActive,
  isWebviewGesturePassthroughActive
} from './webview-drag-passthrough'

it('keeps native drag ownership independent of overlapping renderer gestures', () => {
  const releaseNative = acquireWebviewsDragPassthrough('native')
  const releaseTab = acquireWebviewsDragPassthrough()
  const releaseResize = acquireWebviewsDragPassthrough()
  try {
    releaseTab()
    expect(isWebviewGesturePassthroughActive()).toBe(true)

    releaseResize()
    expect(isWebviewDragPassthroughActive()).toBe(true)
    expect(isWebviewGesturePassthroughActive()).toBe(false)
  } finally {
    releaseTab()
    releaseResize()
    releaseNative()
  }
  expect(isWebviewDragPassthroughActive()).toBe(false)
})
