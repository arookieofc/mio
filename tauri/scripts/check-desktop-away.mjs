import assert from 'node:assert/strict'
import { assertReadyHidden, createDevelopmentRendererProbe } from './hidden-renderer-connection.mjs'

const { root, connections, connectRenderer } = createDevelopmentRendererProbe()
let page
try {
  page = await connectRenderer()
  await assertReadyHidden(page, root)
  const result = await page.evaluate(() => window.api.notifications.getDesktopAwayState())
  assert.ok(
    result === true || result === false || result === undefined,
    'away state must be boolean or undefined'
  )
  await assertReadyHidden(page, root)
  console.log(JSON.stringify({ ok: true, away: result ?? null, at: new Date().toISOString() }))
} finally {
  for (const browser of connections) {
    await browser.close().catch(() => {})
  }
}
