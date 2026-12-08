import assert from 'node:assert/strict'
import { assertReadyHidden, createDevelopmentRendererProbe } from './hidden-renderer-connection.mjs'

const { root, connections, connectRenderer } = createDevelopmentRendererProbe()
let page
try {
  page = await connectRenderer()
  await assertReadyHidden(page, root)
  const result = await page.evaluate(() =>
    window.api.settings.previewWarpThemeImport({ kind: 'auto' })
  )
  assert.ok(result !== null && typeof result === 'object', 'preview must resolve to an object')
  assert.strictEqual(typeof result.found, 'boolean', 'found must be a boolean')
  assert.ok(Array.isArray(result.themes), 'themes must be an array')
  assert.ok(Array.isArray(result.skippedFiles), 'skippedFiles must be an array')
  await assertReadyHidden(page, root)
  console.log(
    JSON.stringify({
      ok: true,
      found: result.found,
      themes: result.themes.length,
      at: new Date().toISOString()
    })
  )
} finally {
  for (const browser of connections) {
    await browser.close().catch(() => {})
  }
}
