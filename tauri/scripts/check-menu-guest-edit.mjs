import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { createDevelopmentRendererProbe } from './hidden-renderer-connection.mjs'
import { createHiddenGuestProbe, invoke, writeGuestProbeEvidence } from './hidden-guest-probe.mjs'

// Live Windows proof for Edit > Copy/SelectAll/Paste guest routing: the guest
// init script reports focus over the shortcut bridge so the host knows the
// most recently focused page, and the menu handler evaluates execCommand
// inside that child webview instead of bouncing off the unfocused main
// window, matching Electron's webContents.getFocusedWebContents() branch. A
// native command drives the same shared helper the menu calls: selectAll shows
// an observable selection, copy fires an observable copy event, unknown
// commands are rejected, and a closed guest reports false so the caller falls
// back to the renderer event. Refuses visible windows and foreign checkouts
// like the sibling checks.
const { root, connections, connectRenderer } = createDevelopmentRendererProbe()
const PORT = 19236
const PAGE_ID = `e2e-guest-edit-${Date.now().toString(36)}`

// Why a focused input with a known value: the menu route must land in the
// guest document, so selectAll has an observable selection and copy has an
// observable copy event to prove the execCommand ran there.
const guestHtml = `<!doctype html><html><body><input id="f" value="hello"><script>document.getElementById("f").focus();</script></body></html>`

const { serve, prepareGuest, childEvaluate, closeGuest } = createHiddenGuestProbe({
  html: guestHtml,
  port: PORT,
  pageId: PAGE_ID
})

async function guestEdit(page, command) {
  return invoke(page, 'mio_browser_guest_edit', { command })
}

function step(message) {
  console.log(`[guest-edit-check] ${message}`)
}

let server
let page
try {
  server = await serve()
  page = await connectRenderer()
  await prepareGuest(page, root, step)

  // The guest posts focus over the shortcut bridge; poll until the host
  // records this page as the focused guest (same state the menu reads).
  let routed = false
  for (let attempt = 0; attempt < 100; attempt++) {
    routed = await guestEdit(page, 'selectAll')
    if (routed) {
      break
    }
    await delay(100)
  }
  assert.equal(routed, true, 'The focused guest never registered for menu routing.')
  step('host routes into the focused guest')

  const selection = await childEvaluate(
    page,
    "[document.getElementById('f').selectionStart, document.getElementById('f').selectionEnd]"
  )
  assert.deepEqual(selection, [0, 5], 'selectAll did not select the guest input value.')
  step('selectAll selected the guest input through the menu route')

  await childEvaluate(
    page,
    "window.__copySeen = 0; document.addEventListener('copy', () => window.__copySeen++, true);"
  )
  assert.equal(await guestEdit(page, 'copy'), true, 'copy did not route into the focused guest.')
  let copySeen = 0
  for (let attempt = 0; attempt < 100; attempt++) {
    copySeen = await childEvaluate(page, 'window.__copySeen')
    if (copySeen > 0) {
      break
    }
    await delay(100)
  }
  assert.ok(copySeen > 0, 'copy never executed in the guest document.')
  step('copy executed in the guest document through the menu route')

  await assert.rejects(guestEdit(page, 'document.cookie'), /unknown guest edit command/)
  step('arbitrary scripts are rejected')

  await invoke(page, 'mio_browser_close', { browserPageId: PAGE_ID })
  await delay(500)
  assert.equal(
    await guestEdit(page, 'selectAll'),
    false,
    'A closed guest still claims menu routing.'
  )
  step('closed guest falls back to the renderer event')

  await writeGuestProbeEvidence(root, 'tauri-menu-guest-edit-check-latest.json', {
    selection,
    copySeen
  })
  step('evidence written, page closed')
} finally {
  await closeGuest(page, connections, server)
}
console.log('[guest-edit-check] passed')
