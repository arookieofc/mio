import type { EditorOutlineSymbol } from './editor-outline-symbols'

export type EditorBreadcrumbSnapshot = {
  roots: readonly EditorOutlineSymbol[]
  trail: readonly EditorOutlineSymbol[]
  jump?: (declaration: number) => boolean
}

export function createEditorBreadcrumbChannel() {
  let snapshot: EditorBreadcrumbSnapshot | null = null
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    publish(next: EditorBreadcrumbSnapshot | null) {
      if (
        snapshot === next ||
        (snapshot &&
          next &&
          snapshot.roots === next.roots &&
          snapshot.trail.length === next.trail.length &&
          snapshot.trail.every((part, index) => part === next.trail[index]))
      ) {
        return
      }
      snapshot = next
      listeners.forEach((listener) => listener())
    }
  }
}

export type EditorBreadcrumbChannel = ReturnType<typeof createEditorBreadcrumbChannel>
