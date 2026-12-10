import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { ConfirmationDialogContextValue } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import {
  openEditorSource,
  type EditorSourceWorkspace
} from '@/lib/editor/file-operations/editor-source-location'
import { openEditorFilesOnHost } from '@/lib/editor/file-operations/editor-language-host'
import {
  assertDraftsCurrent,
  captureDrafts
} from '@/components/editor/codemirror/openidea-workspace-drafts'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import type { RuntimeReadableFileContent } from '@/runtime/files/runtime-file-client-types'
import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot,
  resolveRuntimePath
} from '../../../../../../shared/file-access/cross-platform-path'
import type {
  OpenIdeaFileUsage,
  OpenIdeaFileUsagesResult
} from '../../../../../../shared/rpc-contract/editor/openidea-file-usages'
import type { TreeNode } from '../tree/file-explorer-types'
import type { FileExplorerOperationGuard } from '../navigation/file-explorer-operation-owner'

type SafeDeleteOptions = {
  node: TreeNode
  worktreeId: string
  root: string
  guard: FileExplorerOperationGuard
  readSource: () => Promise<RuntimeReadableFileContent>
  confirm: ConfirmationDialogContextValue
  isWindows: boolean
}

export type SafeDeleteSnapshot = {
  assertCurrent: () => void
  assertSourceMatches: (current: RuntimeReadableFileContent) => void
}

export function canCheckFileDeleteUsages(node: TreeNode): boolean {
  const owner = node.operationOwner
  return (
    !node.isDirectory &&
    !node.isSymlink &&
    !node.outsideProject &&
    (owner?.kind === 'local' ||
      (owner?.kind === 'runtime' && !owner.executionHostId.startsWith('ssh:')))
  )
}

function FileUsageList({
  usages,
  open
}: {
  usages: OpenIdeaFileUsage[]
  open: (usage: OpenIdeaFileUsage) => void
}) {
  if (!usages.length) {
    return null
  }
  return (
    <ul className="scrollbar-sleek max-h-48 overflow-y-auto rounded-md border border-border">
      {usages.map((usage) => {
        const {
          relativePath,
          position: { line, col }
        } = usage
        const label = [relativePath, line + 1, col + 1].join(':')
        return (
          <li key={label}>
            <Button
              variant="ghost-inset"
              size="sm"
              className="w-full min-w-0 justify-start"
              onClick={() => open(usage)}
              title={label}
            >
              <span className="truncate font-mono text-xs">{label}</span>
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

function reportUnavailable() {
  toast.warning(
    translate(
      'ideSafeDelete.unavailable',
      'The workspace language service could not check usages. The file was kept.'
    )
  )
  return null
}

export async function confirmFileUsageDelete({
  node,
  worktreeId,
  root,
  guard,
  readSource,
  confirm,
  isWindows
}: SafeDeleteOptions): Promise<SafeDeleteSnapshot | null> {
  const route = guard.assertCurrent()
  const relativePath = relativePathInsideRoot(root, node.path)
  if (!relativePath || route.connectionId || !canCheckFileDeleteUsages(node)) {
    return reportUnavailable()
  }
  const workspace = { target: route.target, worktreeId, root } satisfies EditorSourceWorkspace
  const dirtyFiles = openEditorFilesOnHost(route.target, root, worktreeId).filter(
    (file) => file.isDirty
  )
  if (
    dirtyFiles.some(
      (file) =>
        normalizeRuntimePathForComparison(file.filePath) ===
        normalizeRuntimePathForComparison(node.path)
    )
  ) {
    toast.warning(
      translate('ideSafeDelete.saveFirst', 'Save this file before checking its usages.')
    )
    return null
  }
  const drafts = captureDrafts(workspace)
  const abort = new AbortController()
  let progress: ReturnType<typeof toast.loading> | undefined
  const showProgress = setTimeout(() => {
    progress = toast.loading(translate('ideSafeDelete.searching', 'Checking file usages…'), {
      cancel: { label: translate('common.cancel', 'Cancel'), onClick: () => abort.abort() }
    })
  }, 350)
  const [source, result] = await Promise.all([
    readSource(),
    callRuntimeRpc<OpenIdeaFileUsagesResult>(
      route.target,
      'editor.fileUsages',
      { worktree: toRuntimeWorktreeSelector(worktreeId), expectedRoot: root, relativePath },
      { signal: abort.signal, timeoutMs: 20_000, beforeSend: () => guard.assertCurrent() }
    )
  ])
    .catch(() => [null, null] as const)
    .finally(() => {
      clearTimeout(showProgress)
      if (progress !== undefined) {
        toast.dismiss(progress)
      }
    })
  if (abort.signal.aborted) {
    return null
  }
  if (!source || source.isBinary || result?.kind !== 'checked') {
    return reportUnavailable()
  }

  const assertCurrent = () => {
    guard.assertCurrent()
    assertDraftsCurrent(workspace, drafts)
  }
  assertCurrent()
  const { usages } = result
  const incomplete = result.incomplete || dirtyFiles.length > 0
  const destination =
    route.target.kind === 'environment'
      ? translate('ideSafeDelete.remote', 'This permanently deletes the file on the remote host.')
      : isWindows
        ? translate('ideSafeDelete.recycle', 'The file will move to the Recycle Bin.')
        : translate('ideSafeDelete.trash', 'The file will move to the Trash.')
  const finding = usages.length
    ? translate(
        'ideSafeDelete.found',
        'Found usages in other files. Open a location to inspect it.'
      )
    : translate('ideSafeDelete.none', 'The language service found no usages in other files.')
  const coverage = incomplete
    ? translate('ideSafeDelete.partial', 'The search is incomplete. Some usages may be missing.')
    : ''
  const confirmed = await confirm({
    title: translate('ideSafeDelete.title', 'Safe Delete'),
    subtitle: node.name,
    description: [finding, coverage, destination].filter(Boolean).join('\n'),
    confirmLabel:
      usages.length || incomplete
        ? translate('ideSafeDelete.anyway', 'Delete anyway')
        : translate('common.delete', 'Delete'),
    confirmVariant: 'destructive',
    initialFocus: 'cancel',
    ignoresOpeningGesture: 'buttons',
    signal: abort.signal,
    details: (
      <FileUsageList
        usages={usages}
        open={({ relativePath: path, position }) => {
          abort.abort()
          try {
            guard.assertCurrent()
            openEditorSource(
              resolveRuntimePath(root, path),
              position.line + 1,
              position.col + 1,
              workspace
            )
          } catch {
            toast.warning(
              translate(
                'ideSafeDelete.workspaceChanged',
                'The workspace changed. Check usages again.'
              )
            )
          }
        }}
      />
    )
  })
  return confirmed
    ? {
        assertCurrent,
        assertSourceMatches(current) {
          assertCurrent()
          if (
            current.isBinary ||
            current.content !== source.content ||
            current.fileIdentity !== source.fileIdentity
          ) {
            throw new Error(
              translate(
                'ideSafeDelete.changed',
                'The file changed. Check its usages again before deleting.'
              )
            )
          }
        }
      }
    : null
}
