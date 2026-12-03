import { dirname } from '@/lib/path'
import { toLf } from '../../../../../shared/editor/saving/editor-end-of-line'
import {
  normalizeRuntimePathForComparison as key,
  relativePathInsideRoot,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import type { OpenIdeaDocumentResult } from '../../../../../shared/rpc-contract/editor/openidea-document'
import type {
  FileMoveOperation,
  FileMoveResult
} from '../../../../../shared/rpc-contract/editor/openidea-file-move'
import { FileExplorerOperationRefused } from '@/components/right-sidebar/file-explorer/mutations/fileExplorerUndoRedo'
import { WorkspaceEditFileList } from '@/components/editor/code-intelligence/WorkspaceEditFileList'
import {
  assertDraftsCurrent,
  captureDrafts,
  changed,
  updateOpenFiles
} from '@/components/editor/codemirror/openidea-workspace-drafts'
import { requestEditorSaveQuiesce } from '@/components/editor/autosave/editor-autosave'
import type { ConfirmationDialogContextValue } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { translate as t } from '@/i18n/i18n'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { applyDraftTextEdits } from '@/components/editor/codemirror/openidea-text-edits'
import { openEditorFilesOnHost } from './editor-language-host'
import type { EditorSourceWorkspace } from './editor-source-location'

export async function prepareFileMove(
  workspace: EditorSourceWorkspace,
  fromPath: string,
  toPath: string,
  confirm: ConfirmationDialogContextValue,
  assertOwner: () => unknown
) {
  const { target, root, worktreeId } = workspace
  const from = relativePathInsideRoot(root, fromPath)
  const to = relativePathInsideRoot(root, toPath)
  if (!from || !to) {
    return null
  }
  const moving = key(dirname(fromPath)) !== key(dirname(toPath))
  const options = {
    wake: false,
    expectedEnvironmentPairingRevision:
      target.kind === 'environment'
        ? getRuntimeEnvironmentRevision(target.environmentId)
        : undefined
  }
  const worktree = toRuntimeWorktreeSelector(worktreeId)
  const status = await callRuntimeRpc<{ configured: boolean; fileMoveProtocol?: number }>(
    target,
    'editor.openIdeaStatus',
    {},
    options
  ).catch((error: unknown) => {
    if (
      target.kind === 'local' ||
      (error instanceof RuntimeRpcCallError && error.code === 'method_not_found')
    ) {
      return null
    }
    throw error
  })
  assertOwner()
  if (!status?.configured || !status.fileMoveProtocol) {
    return null
  }
  const call = (operation: FileMoveOperation) =>
    callRuntimeRpc<FileMoveResult>(
      target,
      'editor.refactorFileMove',
      { worktree, expectedRoot: root, operation },
      { ...options, timeoutMs: 60000 }
    )
  const drafts = captureDrafts(workspace)
  const pins: { relativePath: string; handle: string }[] = []
  async function preview(from: string, to: string) {
    try {
      for (const { relativePath, text } of drafts.values()) {
        const opened = await callRuntimeRpc<OpenIdeaDocumentResult>(
          target,
          'editor.document',
          { worktree, relativePath, operation: { kind: 'open', text: toLf(text) } },
          options
        )
        if (opened.kind !== 'opened') {
          throw new Error(changed)
        }
        pins.push({ relativePath, handle: opened.handle })
      }
      assertOwner()
      assertDraftsCurrent(workspace, drafts)
      return await call({
        kind: 'preview',
        from,
        to,
        drafts: pins.map((pin) => pin.relativePath)
      })
    } finally {
      await Promise.all(
        pins.map(({ relativePath, handle }) =>
          callRuntimeRpc(
            target,
            'editor.document',
            { worktree, relativePath, operation: { kind: 'close', handle } },
            options
          ).catch(() => {})
        )
      )
    }
  }
  const result = await preview(from, to)
  if (result.kind === 'plain') {
    if (
      result.warnings?.length &&
      !(await confirm({
        title: t('ideFileMove.unavailable', 'Reference updates unavailable'),
        description: result.warnings.join('\n'),
        confirmLabel: moving
          ? t('ideFileMove.moveOnly', 'Move only')
          : t('ideFileMove.only', 'Rename only')
      }))
    ) {
      return 'cancelled' as const
    }
    assertOwner()
    assertDraftsCurrent(workspace, drafts)
    return null
  }
  if (result.kind !== 'preview') {
    throw new Error(changed)
  }
  const { files, ticket } = result
  const discard = () => call({ kind: 'discard', ticket }).catch(() => {})
  const plans = files.map((file) => {
    const path = resolveRuntimePath(root, file.path)
    const suffix = relativePathInsideRoot(fromPath, path)
    const moved =
      key(fromPath) === key(path) ? toPath : suffix ? resolveRuntimePath(toPath, suffix) : path
    const before = drafts.get(key(path))?.text
    const after = before === undefined ? undefined : applyDraftTextEdits(before, file.edits)
    return { file, path, moved, before, after }
  })
  try {
    assertOwner()
    assertDraftsCurrent(workspace, drafts)
    if (
      !(await confirm({
        title: moving
          ? t('ideFileMove.moveTitle', 'Move and update references')
          : t('ideFileMove.title', 'Rename and update references'),
        description: moving
          ? t(
              'ideFileMove.moveDescription',
              'Move {{from}} to {{to}} and update these references?',
              { from, to }
            )
          : t('ideFileMove.description', 'Rename {{from}} to {{to}} and update these references?', {
              from,
              to
            }),
        details: (
          <>
            {result.warnings.map((message) => (
              <p key={message}>{message}</p>
            ))}
            <WorkspaceEditFileList files={files} />
          </>
        ),
        confirmLabel: moving
          ? t('ideFileMove.moveApply', 'Move and update')
          : t('ideFileMove.apply', 'Rename and update')
      }))
    ) {
      await discard()
      return 'cancelled' as const
    }
    assertOwner()
    assertDraftsCurrent(workspace, drafts)
  } catch (error) {
    await discard()
    throw error
  }
  let revision = 0
  async function transition(forward: boolean, atDestination: boolean) {
    assertOwner()
    if (forward !== (revision % 2 === 0)) {
      throw new Error('The workspace refactoring history changed.')
    }
    const current = captureDrafts(workspace)
    const edits = new Map<string, (typeof files)[number]>()
    const updated = new Map<string, string>()
    for (const p of plans) {
      const id = key(atDestination ? p.moved : p.path)
      if (current.get(id)?.text !== (forward ? p.before : p.after)) {
        throw new FileExplorerOperationRefused(changed)
      }
      edits.set(id, p.file)
      const text = forward ? p.after : p.before
      if (text !== undefined) {
        updated.set(id, text)
      }
    }
    const open = openEditorFilesOnHost(target, root, worktreeId).filter((f) =>
      edits.has(key(f.filePath))
    )
    if (
      open.some(
        (f) => f.readOnly || f.csvPreviewOnly || f.externalMutation || f.pendingOwnerMigration
      )
    ) {
      throw new FileExplorerOperationRefused(changed)
    }
    const releases: (() => void)[] = []
    try {
      for (const file of open) {
        releases.push(await requestEditorSaveQuiesce({ fileId: file.id, discard: true }))
      }
      assertOwner()
      assertDraftsCurrent(workspace, current)
      const op = { kind: 'transition', ticket, revision } as const
      // Repeating a lost receipt is safe: the host advances each revision exactly once.
      const reply = await call(op).catch((error) => {
        assertOwner()
        return call(op).catch(async () => {
          const status = await call({ kind: 'status', ticket })
          if (status.kind === 'revision' && status.revision === revision + 1) {
            return status
          }
          throw error
        })
      })
      if (reply.kind === 'refused') {
        throw new FileExplorerOperationRefused(reply.reason)
      }
      if (reply.kind !== 'revision' || reply.revision !== revision + 1) {
        throw new Error('The workspace refactoring receipt is unavailable.')
      }
      revision = reply.revision
      assertOwner()
      updateOpenFiles(workspace, edits, current, updated)
    } finally {
      for (const release of releases) {
        release()
      }
    }
  }
  return (forward: boolean) => ({
    forward: () => transition(forward, !forward),
    rollback: () => transition(!forward, !forward)
  })
}
