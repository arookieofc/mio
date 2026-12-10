import { useState, useSyncExternalStore } from 'react'
import { ChevronRight, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import {
  getRuntimeEnvironmentRevision,
  onRuntimeEnvironmentRevisionsPublished
} from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { openIdeaLibraryPath } from '../../../../../../shared/editor/openidea-library-path'
import { toRuntimeExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { OpenIdeaLibraryTreeResult } from '../../../../../../shared/rpc-contract/editor/openidea-library-tree'
import { useFileListOperationOwner } from '../navigation/file-explorer-operation-owner'
import { createFileExplorerLibraryRequest } from './file-explorer-library-client'
import {
  FileExplorerLibraryGroup,
  navigateFileExplorerLibraryRows
} from './FileExplorerLibraryRows'

function LibraryPane({
  workspace,
  pairingRevision
}: {
  workspace: EditorSourceWorkspace
  pairingRevision?: number
}) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [catalog, setCatalog] = useState<Extract<
    OpenIdeaLibraryTreeResult,
    { kind: 'groups' }
  > | null>()
  const [refreshCount, setRefreshCount] = useState(0)
  const request = createFileExplorerLibraryRequest(workspace, pairingRevision)
  const refreshLabel = t('ideLibraries.refresh', 'Refresh external libraries')
  async function load(refresh: boolean) {
    if (loading) {
      return
    }
    setLoading(true)
    const result = await request({ kind: 'groups', refresh })
    setCatalog(result?.kind === 'groups' ? result : null)
    if (refresh) {
      setRefreshCount((count) => count + 1)
    }
    setLoading(false)
  }
  const openSource = async (root: string, segments: string[]) => {
    const result = await request({ kind: 'open', root, segments })
    if (result?.kind === 'source') {
      const { handle, title } = result.source
      useCodeIntelligenceStore.getState().jumpToLocation({
        workspace,
        filePath: openIdeaLibraryPath(handle, title, pairingRevision),
        line: 1,
        column: 1
      })
    } else if (result) {
      toast.error(
        t(
          'ideLibraries.openFailed',
          'This library file could not be opened. Refresh the library list and try again.'
        )
      )
    }
  }

  return (
    <section
      className="flex max-h-[45%] min-h-0 shrink-0 flex-col border-t border-border"
      data-ignore-file-explorer-keys="true"
    >
      <Collapsible
        className="flex min-h-0 flex-col"
        open={open}
        onOpenChange={(expanded) => {
          setOpen(expanded)
          if (expanded && catalog === undefined) {
            void load(false)
          }
        }}
      >
        <div className="flex h-9 shrink-0 items-center">
          <CollapsibleTrigger variant="sidebar-section" className="h-9 min-w-0 flex-1">
            <ChevronRight
              className="size-3 shrink-0 text-muted-foreground group-data-[state=open]:rotate-90"
              aria-hidden="true"
            />
            {t('ideLibraries.section', 'External Libraries')}
          </CollapsibleTrigger>
          {open && (
            <Button
              aria-label={refreshLabel}
              title={refreshLabel}
              variant="ghost-muted"
              size="icon-xs"
              className="mx-1.5 shrink-0"
              disabled={loading}
              onClick={() => void load(true)}
            >
              {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            </Button>
          )}
        </div>
        <CollapsibleContent
          className="flex min-h-0 flex-col"
          aria-busy={loading}
          onKeyDown={navigateFileExplorerLibraryRows}
        >
          <div key={refreshCount} className="scrollbar-sleek min-h-0 overflow-y-auto py-1">
            {catalog?.groups.map((group) => (
              <FileExplorerLibraryGroup
                key={JSON.stringify([group.name, group.roots[0]?.id])}
                group={group}
                request={request}
                openSource={openSource}
              />
            ))}
            {(!catalog?.groups.length || catalog.incomplete) && (
              <div role="status" className="px-3 py-1 text-xs text-muted-foreground">
                {loading
                  ? t('ideLibraries.loading', 'Loading libraries…')
                  : catalog === null
                    ? t(
                        'ideLibraries.unavailable',
                        'External libraries require a trusted project and OpenIDEA on the workspace host.'
                      )
                    : catalog?.incomplete
                      ? t(
                          'ideLibraries.incomplete',
                          'Some libraries are unavailable. Refresh to try again.'
                        )
                      : t('ideLibraries.empty', 'No libraries detected')}
              </div>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}

export function FileExplorerLibraries({ workspace }: { workspace: Worktree | null }) {
  const owner = useFileListOperationOwner(workspace?.id ?? null)
  const environmentId =
    owner.kind === 'runtime' &&
    owner.executionHostId === toRuntimeExecutionHostId(owner.environmentId)
      ? owner.environmentId
      : undefined
  const revision = useSyncExternalStore(onRuntimeEnvironmentRevisionsPublished, () =>
    environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined
  )
  if (!workspace || (owner.kind !== 'local' && (!environmentId || revision === undefined))) {
    return null
  }
  return (
    <LibraryPane
      key={JSON.stringify([workspace.id, workspace.path, environmentId, revision])}
      workspace={{
        worktreeId: workspace.id,
        root: workspace.path,
        target: environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
      }}
      pairingRevision={revision}
    />
  )
}
