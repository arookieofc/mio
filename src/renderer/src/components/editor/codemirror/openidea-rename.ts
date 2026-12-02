import type { Text } from '@codemirror/state'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'
import type { OpenIdeaRenameFile } from '../../../../../shared/rpc-contract/editor/openidea-document'
import {
  normalizeRuntimePathForComparison,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import { openEditorFilesOnHost } from '@/lib/editor/file-operations/editor-language-host'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { useAppStore } from '@/store'
import type {
  EditorRenameTarget,
  EditorRenamePreview
} from '@/store/code-intelligence/code-intelligence-types'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import type { OpenIdeaRoute } from './openidea-editor-route'
import { sendOpenIdeaDocument as send } from './openidea-document-rpc'

type Target = Exclude<Awaited<ReturnType<OpenIdeaEditorDocument['renameTarget']>>, null | 'legacy'>
type Draft = { relativePath: string; text: string }
const changed = 'A workspace draft changed. Refresh the rename preview.'

function captureDrafts(workspace: EditorSourceWorkspace) {
  const state = useAppStore.getState()
  const drafts = new Map<string, Draft>()
  for (const file of openEditorFilesOnHost(
    workspace.target,
    workspace.root,
    workspace.worktreeId
  )) {
    const text = state.editorDrafts[file.id]
    if (text === undefined && !file.isDirty) {
      continue
    }
    const key = normalizeRuntimePathForComparison(file.filePath)
    if (text === undefined || (drafts.has(key) && drafts.get(key)?.text !== text)) {
      throw new Error('Resolve the divergent workspace drafts before renaming.')
    }
    drafts.set(key, { relativePath: file.relativePath, text })
  }
  return drafts
}

function assertDraftsCurrent(workspace: EditorSourceWorkspace, expected: Map<string, Draft>) {
  const current = captureDrafts(workspace)
  if (
    current.size !== expected.size ||
    Array.from(current).some(([key, draft]) => expected.get(key)?.text !== draft.text)
  ) {
    throw new Error(changed)
  }
}

function updateOpenFiles(
  workspace: EditorSourceWorkspace,
  changes: Map<string, OpenIdeaRenameFile>,
  drafts: Map<string, Draft>,
  updated: Map<string, string>
): void {
  const state = useAppStore.getState()
  const reload = new Set<string>()
  for (const file of openEditorFilesOnHost(
    workspace.target,
    workspace.root,
    workspace.worktreeId
  )) {
    const key = normalizeRuntimePathForComparison(file.filePath)
    if (!changes.has(key)) {
      continue
    }
    const current = state.editorDrafts[file.id]
    const after = updated.get(key)
    if (current === undefined && !file.isDirty) {
      reload.add(file.id)
    } else if (current !== undefined && current === drafts.get(key)?.text && after !== undefined) {
      state.setEditorDraft(file.id, after)
    } else {
      state.setExternalMutation(file.id, 'changed')
    }
  }
  if (reload.size) {
    useAppStore.setState((s) => ({
      openFiles: s.openFiles.map((f) =>
        reload.has(f.id) && !f.isDirty
          ? {
              ...f,
              fileContentReloadNonce: (f.fileContentReloadNonce ?? 0) + 1
            }
          : f
      )
    }))
  }
}

async function readRenamedDraft(
  route: OpenIdeaRoute,
  handle: string,
  ticket: string,
  draft: string
): Promise<string> {
  let text = ''
  while (true) {
    const chunk = await send(route, {
      kind: 'renameDraft',
      handle,
      ticket,
      draft,
      offset: text.length
    })
    if (chunk.kind !== 'renameDraft') {
      throw new Error('The renamed draft is no longer available')
    }
    text += chunk.text
    if (!chunk.remaining) {
      return text
    }
  }
}

async function previewRename(
  target: Target,
  workspace: EditorSourceWorkspace,
  pos: OpenIdeaPosition,
  newName: string,
  source: Text
): Promise<EditorRenamePreview> {
  const drafts = captureDrafts(workspace)
  const pins: { route: OpenIdeaRoute; handle: string; key: string }[] = []
  let applying = false
  let awaitingReceipt = false
  let disposed = false
  const release = () => {
    for (const { route, handle } of pins.splice(0)) {
      void send(route, { kind: 'close', handle }).catch(() => {})
    }
  }
  try {
    const sourcePin = await send(target.route, { kind: 'open', text: source.toString() })
    if (sourcePin.kind !== 'opened' || sourcePin.version !== target.version) {
      if (sourcePin.kind === 'opened') {
        void send(target.route, { kind: 'close', handle: sourcePin.handle }).catch(() => {})
      }
      throw new Error(changed)
    }
    const sourceKey = normalizeRuntimePathForComparison(
      resolveRuntimePath(workspace.root, target.route.relativePath)
    )
    pins.push({ route: target.route, handle: sourcePin.handle, key: sourceKey })
    for (const [key, draft] of drafts) {
      if (key === sourceKey) {
        if (draft.text !== source.toString()) {
          throw new Error(changed)
        }
        continue
      }
      const route = { ...target.route, relativePath: draft.relativePath }
      const opened = await send(route, { kind: 'open', text: draft.text })
      if (opened.kind !== 'opened') {
        throw new Error(changed)
      }
      pins.push({ route, handle: opened.handle, key })
    }
    if (!target.isCurrent()) {
      throw new Error(changed)
    }
    const { version, route } = target
    const { handle } = sourcePin
    const preview = await send(route, { kind: 'previewRename', handle, version, pos, newName })
    if (preview.kind !== 'renamePreview') {
      throw new Error(changed)
    }
    const changes = new Map(
      preview.files.map((f) => [
        normalizeRuntimePathForComparison(resolveRuntimePath(workspace.root, f.path)),
        f
      ])
    )
    assertDraftsCurrent(workspace, drafts)
    return {
      files: preview.files,
      get awaitingReceipt() {
        return awaitingReceipt
      },
      dispose: () => {
        disposed = true
        if (!applying) {
          release()
        }
      },
      async apply() {
        if (applying) {
          throw new Error('Rename is already in progress')
        }
        applying = true
        try {
          if (awaitingReceipt) {
            const status = await send(route, {
              kind: 'renameStatus',
              handle,
              ticket: preview.ticket
            })
            if (status.kind !== 'renameStatus') {
              awaitingReceipt = false
              throw new Error(
                'Rename receipt has expired. Check the affected files before retrying.'
              )
            }
            awaitingReceipt = status.applied
          }
          if (!awaitingReceipt) {
            if (!target.isCurrent()) {
              throw new Error(changed)
            }
            assertDraftsCurrent(workspace, drafts)
            const protectedFile = openEditorFilesOnHost(
              workspace.target,
              workspace.root,
              workspace.worktreeId
            ).find(
              (f) =>
                changes.has(normalizeRuntimePathForComparison(f.filePath)) &&
                (f.readOnly || f.csvPreviewOnly || f.pendingOwnerMigration || f.externalMutation)
            )
            if (protectedFile) {
              throw new Error(
                `Resolve the read-only or changed file before renaming: ${protectedFile.relativePath}`
              )
            }
          }
          const affected = pins.filter((pin) => changes.has(pin.key) && drafts.has(pin.key))
          awaitingReceipt = true
          const reply = await send(route, {
            kind: 'applyRename',
            handle,
            version,
            ticket: preview.ticket,
            drafts: affected.map((pin) => pin.handle)
          })
          if (reply.kind !== 'renameApplied') {
            throw new Error(changed)
          }
          const updated = new Map<string, string>()
          for (const pin of affected) {
            updated.set(pin.key, await readRenamedDraft(route, handle, preview.ticket, pin.handle))
          }
          updateOpenFiles(workspace, changes, drafts, updated)
          awaitingReceipt = false
        } catch (error) {
          if (awaitingReceipt) {
            const status = await send(route, {
              kind: 'renameStatus',
              handle,
              ticket: preview.ticket
            }).catch(() => null)
            if (status) {
              awaitingReceipt = status.kind === 'renameStatus' && status.applied
            }
          }
          throw error
        } finally {
          applying = false
          if (!awaitingReceipt || disposed) {
            release()
          }
        }
      }
    }
  } catch (error) {
    release()
    throw error
  }
}

export async function prepareEditorRename(
  document: OpenIdeaEditorDocument,
  doc: Text,
  pos: OpenIdeaPosition,
  workspace?: EditorSourceWorkspace
): Promise<EditorRenameTarget | null | 'legacy'> {
  const target = await document.renameTarget(doc, pos)
  if (!target || target === 'legacy') {
    return target
  }
  if (!workspace) {
    throw new Error('Rename needs a workspace on the execution host')
  }
  const { start, end } = target.range
  const name = doc.sliceString(
    doc.line(start.line + 1).from + start.col,
    doc.line(end.line + 1).from + end.col
  )
  return { name, preview: (newName) => previewRename(target, workspace, pos, newName, doc) }
}
