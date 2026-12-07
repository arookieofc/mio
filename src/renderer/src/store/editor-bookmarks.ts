import { create } from 'zustand'
import type { BookmarkAnchor } from '@/lib/editor/bookmarks/editor-bookmark-anchor'

export type EditorBookmark = {
  id: string
  path: string
  anchor: BookmarkAnchor
}

export type WorkspaceBookmark =
  | EditorBookmark
  | { id: string; path: string; kind: 'file' | 'folder' }

export const EMPTY_BOOKMARKS: readonly WorkspaceBookmark[] = []
const STORAGE_PREFIX = 'mio.editorBookmarks.v1:'

export function isLineBookmark(bookmark: WorkspaceBookmark): bookmark is EditorBookmark {
  return 'anchor' in bookmark
}

function isFingerprint(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffffff
}

function isBookmark(value: unknown): value is WorkspaceBookmark {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !('path' in value) ||
    typeof value.path !== 'string'
  ) {
    return false
  }
  if (!('anchor' in value)) {
    return 'kind' in value && (value.kind === 'file' || value.kind === 'folder')
  }
  const { anchor } = value
  return (
    !('kind' in value) &&
    typeof anchor === 'object' &&
    anchor !== null &&
    'line' in anchor &&
    typeof anchor.line === 'number' &&
    Number.isSafeInteger(anchor.line) &&
    anchor.line > 0 &&
    'text' in anchor &&
    isFingerprint(anchor.text) &&
    'before' in anchor &&
    (anchor.before === null || isFingerprint(anchor.before)) &&
    'after' in anchor &&
    (anchor.after === null || isFingerprint(anchor.after)) &&
    (!('detached' in anchor) || anchor.detached === true)
  )
}

function decode(raw: string | null): readonly WorkspaceBookmark[] {
  try {
    const values: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(values) ? values.filter(isBookmark) : EMPTY_BOOKMARKS
  } catch {
    return EMPTY_BOOKMARKS
  }
}

export const useEditorBookmarks = create<{
  byScope: ReadonlyMap<string, readonly WorkspaceBookmark[]>
  pendingReveal: { scope: string; id: string; viewId: string; expires: number } | null
}>(() => ({ byScope: new Map(), pendingReveal: null }))

function publish(scope: string, bookmarks: readonly WorkspaceBookmark[]) {
  useEditorBookmarks.setState((state) => ({
    byScope: new Map(state.byScope).set(scope, bookmarks)
  }))
}

function read(scope: string) {
  try {
    return decode(localStorage.getItem(STORAGE_PREFIX + scope))
  } catch {
    return EMPTY_BOOKMARKS
  }
}

export function loadEditorBookmarks(scope: string): readonly WorkspaceBookmark[] {
  const current = useEditorBookmarks.getState().byScope.get(scope)
  if (current) {
    return current
  }
  const bookmarks = read(scope)
  publish(scope, bookmarks)
  return bookmarks
}

export function updateEditorBookmarks(
  scope: string,
  update: (marks: readonly WorkspaceBookmark[]) => readonly WorkspaceBookmark[]
): void {
  const current = loadEditorBookmarks(scope)
  const next = update(current)
  if (current === next) {
    return
  }
  try {
    if (next.length > 0) {
      localStorage.setItem(STORAGE_PREFIX + scope, JSON.stringify(next))
    } else {
      localStorage.removeItem(STORAGE_PREFIX + scope)
    }
  } catch {
    // A private or full store can still hold bookmarks for the current window.
  }
  publish(scope, next)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith(STORAGE_PREFIX)) {
      const scope = event.key.slice(STORAGE_PREFIX.length)
      if (useEditorBookmarks.getState().byScope.has(scope)) {
        publish(scope, decode(event.newValue))
      }
    }
  })
}
