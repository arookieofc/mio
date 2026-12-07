import { useEffect, useState } from 'react'
import { useAppStore } from '@/store'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { debounceRuntimeFileRequest } from '@/runtime/files/runtime-file-request-debounce'
import { MIO_EDITOR_FILE_SAVED_EVENT } from '../autosave/editor-autosave'
import { editorSavedEventView } from '../save/commands/editor-saved-event-view'
import type { WorkspacePanelRequest } from '../workspace-panel/workspace-panel-state'
import { createWorkspaceTodoSource, type TodoFile } from './workspace-todo-source'

type TodoSource = ReturnType<typeof createWorkspaceTodoSource>
type TodoScan =
  | { kind: 'pending' }
  | { kind: 'failed'; detail?: string }
  | { kind: 'ready'; source: TodoSource; files: TodoFile[]; truncated: boolean }

export function useWorkspaceTodos(request: WorkspacePanelRequest, root: string) {
  const [scan, setScan] = useState<TodoScan>({ kind: 'pending' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let controller: AbortController | undefined
    let activeSource: TodoSource | undefined

    function query(delayMs = 0) {
      controller?.abort()
      const next = new AbortController()
      controller = next
      async function run() {
        if (next.signal.aborted) {
          return
        }
        const source = createWorkspaceTodoSource(request, root)
        activeSource = source
        const results = await source.scan(next.signal)
        if (!next.signal.aborted) {
          setScan(results ? { kind: 'ready', source, ...results } : { kind: 'failed' })
        }
      }
      void Promise.resolve()
        .then(() => (delayMs ? debounceRuntimeFileRequest(delayMs, next.signal, run) : run()))
        .catch((error: unknown) => {
          if (!next.signal.aborted) {
            setScan({ kind: 'failed', detail: readIpcErrorDetail(error) })
          }
        })
    }
    function onSave(event: Event) {
      if (!(event instanceof CustomEvent)) {
        return
      }
      const state = useAppStore.getState()
      const file = editorSavedEventView(state.openFiles, event.detail)
      if (file && activeSource?.current() && activeSource.owns(file, state)) {
        query(400)
      }
    }

    query()
    window.addEventListener(MIO_EDITOR_FILE_SAVED_EVENT, onSave)
    return () => {
      controller?.abort()
      window.removeEventListener(MIO_EDITOR_FILE_SAVED_EVENT, onSave)
    }
  }, [attempt, request, root])

  return {
    scan,
    refresh: () => {
      setScan({ kind: 'pending' })
      setAttempt((value) => value + 1)
    }
  }
}
