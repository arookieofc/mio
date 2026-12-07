import type { OpenFile } from '@/store/slices/editor/types/open-file'
import type { AppStoreApi } from '../queue/editor-save-queue-contract'
import type { EditorSaveRequest } from '../queue/editor-save-slots'
import { EditorSaveDiscardedError } from '../flush/editor-discard-epoch'
import { editorSaveSourceActions } from './editor-save-source-actions'
import { editorSavePluginHook } from './editor-save-plugin-hook'

export function editorSaveTransform(
  store: AppStoreApi,
  file: OpenFile,
  request: EditorSaveRequest,
  text: string
): Promise<string> | null {
  if (!('operation' in request.invocation)) {
    throw request.invocation.error
  }
  const { operation } = request.invocation
  const edited = editorSaveSourceActions(
    store,
    file,
    operation.mutationContext(),
    request.trigger,
    text,
    () => {
      operation.assertAuthorityCurrent()
      if (request.discardGeneration.discarded) {
        throw new EditorSaveDiscardedError()
      }
    }
  )
  const hook = (content: string) => editorSavePluginHook(store, file, request.trigger, content)
  return edited ? edited.then((content) => hook(content) ?? content) : hook(text)
}
