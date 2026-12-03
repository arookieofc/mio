import type { editor as monacoEditor } from 'monaco-editor'
import { MouseTargetType } from 'monaco-editor/esm/vs/editor/common/standalone/standaloneEnums.js'
import type { DiffCommentLineRange } from './diff-comment-line-range'
import {
  getDiffCommentGutterLineHeight,
  type DiffCommentGutterGeometry
} from './diff-comment-model-gutter'

type DeletedBlock = {
  margin: HTMLElement
  content: HTMLElement
  startLine: number
  endLine: number
  afterModifiedLine: number
  height: number
  scrollOffset: number | null
}

const ZONE_ID_ATTRIBUTE = 'monaco-view-zone'

function isViewZoneTarget(
  target: monacoEditor.IMouseTarget | null
): target is monacoEditor.IMouseTargetViewZone {
  return (
    target !== null &&
    (target.type === MouseTargetType.GUTTER_VIEW_ZONE ||
      target.type === MouseTargetType.CONTENT_VIEW_ZONE)
  )
}

export function createInlineOriginalDiffCommentGutter(
  diffEditor: monacoEditor.IDiffEditor,
  editorDomNode: HTMLElement
): DiffCommentGutterGeometry & { dispose: () => void } {
  const original = diffEditor.getOriginalEditor()
  const modified = diffEditor.getModifiedEditor()
  let blocks: Map<string, DeletedBlock> | null = null
  let rangeToPaint: DiffCommentLineRange | null = null
  let bands: HTMLElement[] = []

  const getBlocks = (): ReadonlyMap<string, DeletedBlock> => {
    if (blocks) {
      return blocks
    }
    blocks = new Map()
    const changes = diffEditor
      .getLineChanges()
      ?.filter((change) => change.originalEndLineNumber > 0)
    const margins = editorDomNode.querySelectorAll<HTMLElement>(
      `.inline-deleted-margin-view-zone[${ZONE_ID_ATTRIBUTE}]`
    )
    const contents = editorDomNode.querySelectorAll<HTMLElement>(
      `.line-delete-selectable[${ZONE_ID_ATTRIBUTE}]`
    )

    // Monaco emits both lists in diff order. Other inline renderers may omit deleted blocks.
    if (changes?.length !== margins.length || changes.length !== contents.length) {
      return blocks
    }
    const originalLineCount = original.getModel()?.getLineCount() ?? 0
    const lineHeight = getDiffCommentGutterLineHeight(modified)
    for (const [index, change] of changes.entries()) {
      const margin = margins[index]
      const content = contents[index]
      const id = margin.getAttribute(ZONE_ID_ATTRIBUTE)
      if (
        !id ||
        id !== content.getAttribute(ZONE_ID_ATTRIBUTE) ||
        change.originalEndLineNumber > originalLineCount
      ) {
        continue
      }
      blocks.set(id, {
        margin,
        content,
        startLine: change.originalStartLineNumber,
        endLine: change.originalEndLineNumber,
        afterModifiedLine:
          change.modifiedEndLineNumber === 0
            ? change.modifiedStartLineNumber
            : change.modifiedStartLineNumber - 1,
        height: content.querySelectorAll(':scope > .view-line').length * lineHeight,
        scrollOffset: null
      })
    }
    return blocks
  }

  const findBlock = (line: number): DeletedBlock | null => {
    for (const block of getBlocks().values()) {
      if (line >= block.startLine && line <= block.endLine) {
        return block
      }
    }
    return null
  }

  // Monaco adds whitespace to the hidden original pane for each wrapped continuation.
  const offsetForLine = (block: DeletedBlock, line: number): number =>
    original.getTopForLineNumber(line) - original.getTopForLineNumber(block.startLine)
  const bottomForLine = (block: DeletedBlock, line: number): number =>
    line === block.endLine ? block.height : offsetForLine(block, line + 1)

  const lineAtOffset = (block: DeletedBlock, offset: number): number | null => {
    if (offsetForLine(block, block.endLine) >= block.height) {
      return null
    }
    let first = block.startLine
    let last = block.endLine
    while (first < last) {
      const mid = Math.ceil((first + last) / 2)
      if (offsetForLine(block, mid) <= offset) {
        first = mid
      } else {
        last = mid - 1
      }
    }
    return first
  }

  const getBlockViewportTop = (block: DeletedBlock, editorTop: number): number | null => {
    const rect = block.margin.getBoundingClientRect()
    const scrollTop = modified.getScrollTop()
    if (rect.height > 0) {
      block.scrollOffset = rect.top - editorTop + scrollTop
      return rect.top - editorTop
    }
    return block.scrollOffset === null ? null : block.scrollOffset - scrollTop
  }

  const getLineAtTarget = (
    target: monacoEditor.IMouseTarget | null,
    clientY: number
  ): number | null => {
    if (!isViewZoneTarget(target)) {
      return null
    }
    const block = getBlocks().get(target.detail.viewZoneId)
    if (!block || block.afterModifiedLine !== (target.detail.positionBefore?.lineNumber ?? 0)) {
      return null
    }
    const rect = block.margin.getBoundingClientRect()
    const offset = clientY - rect.top
    return offset >= 0 && offset < rect.height ? lineAtOffset(block, offset) : null
  }

  const paintRange = (range: DiffCommentLineRange | null): void => {
    rangeToPaint = range
    for (const band of bands) {
      band.remove()
    }
    bands = []
    if (!range) {
      return
    }
    const block = findBlock(range.startLine)
    if (!block || range.endLine > block.endLine) {
      return
    }
    const top = offsetForLine(block, range.startLine)
    const bottom = bottomForLine(block, range.endLine)
    if (top < 0 || bottom <= top || bottom > block.height) {
      return
    }
    bands = [
      addRangeBand(block.content, 'orca-diff-comment-range-highlight', top, bottom),
      addRangeBand(block.margin, 'orca-diff-comment-range-margin', top, bottom)
    ]
  }

  const invalidateBlocks = (): void => {
    blocks = null
    if (rangeToPaint) {
      paintRange(rangeToPaint)
    }
  }
  const diffUpdate = diffEditor.onDidUpdateDiff(invalidateBlocks)
  const marginContainer = editorDomNode.querySelector('.margin-view-zones')
  const zoneObserver = new MutationObserver(invalidateBlocks)
  if (marginContainer) {
    zoneObserver.observe(marginContainer, { childList: true })
  }

  return {
    getPressLine(event) {
      if (event.target instanceof Element && event.target.closest('.lightbulb-glyph')) {
        return null
      }
      const target = modified.getTargetAtClientPoint(event.clientX, event.clientY)
      return target?.type === MouseTargetType.GUTTER_VIEW_ZONE
        ? getLineAtTarget(target, event.clientY)
        : null
    },
    getHoverLine: ({ target, event }) => getLineAtTarget(target, event.browserEvent.clientY),
    getFocusLine(anchorLine, editorRect, clientY) {
      const block = findBlock(anchorLine)
      if (!block) {
        return null
      }
      const top = getBlockViewportTop(block, editorRect.top)
      return top === null ? null : lineAtOffset(block, clientY - editorRect.top - top)
    },
    getLineBox(line) {
      const block = findBlock(line)
      if (!block) {
        return null
      }
      const top = getBlockViewportTop(block, editorDomNode.getBoundingClientRect().top)
      return top === null
        ? null
        : { top: top + offsetForLine(block, line), bottom: top + bottomForLine(block, line) }
    },
    paintRange,
    dispose() {
      diffUpdate.dispose()
      zoneObserver.disconnect()
      paintRange(null)
    }
  }
}

function addRangeBand(
  parent: HTMLElement,
  className: string,
  top: number,
  bottom: number
): HTMLElement {
  const band = document.createElement('div')
  band.className = className
  Object.assign(band.style, {
    position: 'absolute',
    pointerEvents: 'none',
    insetInline: '0',
    top: `${top}px`,
    height: `${bottom - top}px`
  })
  parent.prepend(band)
  return band
}
