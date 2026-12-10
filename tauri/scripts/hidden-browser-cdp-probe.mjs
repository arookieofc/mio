export async function invoke(page, command, args) {
  return page.evaluate((params) => window.__TAURI_INTERNALS__.invoke(params.command, params.args), {
    command,
    args
  })
}

export async function childEvaluate(page, pageId, expression, strict) {
  const reply = await invoke(page, 'mio_browser_cdp', {
    args: {
      browserPageId: pageId,
      method: 'Runtime.evaluate',
      params: { expression, returnByValue: true }
    }
  })
  if (reply?.exceptionDetails && strict) {
    throw new Error(`guest evaluate threw: ${JSON.stringify(reply.exceptionDetails).slice(0, 200)}`)
  }
  return reply?.result?.value
}

export async function trustedClick(page, pageId, elementId) {
  const rectJson = await childEvaluate(
    page,
    pageId,
    `(() => { const el = document.getElementById('${elementId}'); el.scrollIntoView({ block: 'center' }); const rect = el.getBoundingClientRect(); return JSON.stringify({ x: rect.x, y: rect.y, width: rect.width, height: rect.height }); })()`,
    true
  )
  const rect = JSON.parse(rectJson)
  const x = Math.round(rect.x + rect.width / 2)
  const y = Math.round(rect.y + rect.height / 2)
  for (const type of ['mousePressed', 'mouseReleased']) {
    await invoke(page, 'mio_browser_cdp', {
      args: {
        browserPageId: pageId,
        method: 'Input.dispatchMouseEvent',
        params: { type, x, y, button: 'left', clickCount: 1 }
      }
    })
  }
}
