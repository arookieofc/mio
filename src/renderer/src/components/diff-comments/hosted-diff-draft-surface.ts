import type { editor } from 'monaco-editor'

/** Monaco hides view zones from assistive technology. The section hosts the form over its reserved row. */
export function createHostedDiffDraftSurface(codeEditor: editor.ICodeEditor, zone: HTMLElement) {
  const section = codeEditor.getDomNode()?.closest<HTMLElement>('[data-hosted-diff-section]')
  if (!section) {
    return undefined
  }

  const surface = document.createElement('div')
  surface.className = 'orca-diff-comment-inline absolute z-10'
  section.appendChild(surface)
  let frame: number | undefined

  const update = (): void => {
    frame = undefined
    const rect = zone.getBoundingClientRect()
    surface.hidden = rect.width === 0 || rect.height === 0
    if (surface.hidden) {
      return
    }
    const sectionRect = section.getBoundingClientRect()
    surface.style.left = `${rect.left - sectionRect.left}px`
    surface.style.top = `${rect.top - sectionRect.top}px`
    const editorRight = codeEditor.getDomNode()?.getBoundingClientRect().right ?? rect.right
    surface.style.width = `${Math.max(0, Math.min(rect.right, editorRight) - rect.left)}px`
  }
  const scheduleLayout = (): void => {
    if (frame === undefined) {
      frame = requestAnimationFrame(update)
    }
  }
  const observer = new ResizeObserver(scheduleLayout)
  observer.observe(zone)
  observer.observe(section)
  const layout = codeEditor.onDidLayoutChange(scheduleLayout)
  const scroll = codeEditor.onDidScrollChange(scheduleLayout)
  scheduleLayout()
  return {
    surface,
    scheduleLayout,
    dispose() {
      observer.disconnect()
      layout.dispose()
      scroll.dispose()
      if (frame !== undefined) {
        cancelAnimationFrame(frame)
      }
      surface.remove()
    }
  }
}
