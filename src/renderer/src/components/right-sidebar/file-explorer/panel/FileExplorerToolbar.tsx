import React from 'react'
import { Ellipsis, ListCollapse, Loader2, LocateFixed, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { TextTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { WorktreeOpenInMenuItems } from '@/components/sidebar/workspace-actions/open/WorktreeOpenInMenu'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store/index'
import { selectedBookmarkWorkspace } from '@/lib/editor/bookmarks/editor-bookmark-workspace'
import { showEditorBookmarks } from '@/lib/editor/bookmarks/editor-bookmark-navigation'
import { FileExplorerSortMenu } from './FileExplorerSortMenu'
import {
  currentWorkspaceEditHistoryScope,
  runWorkspaceEditHistoryAction,
  useWorkspaceEditHistoryActions
} from '@/components/editor/code-intelligence/workspace-edit-history-actions'

type FileExplorerToolbarProps = {
  repoName: string
  worktreePath: string
  connectionId?: string | null
  runtimeEnvironmentId?: string | null
  ownerUnresolved?: boolean
  workspaceId?: string | null
  activeEditorFilePath: string | null
  refresh: {
    isRefreshing: boolean
    showRefreshSpinner: boolean
    handleRefresh: () => void
  }
  canRefresh: boolean
  canCollapseAll: boolean
  onCollapseAll: () => void
  showGitIgnoredFilesToggle: boolean
  showGitIgnoredFiles: boolean
  onToggleGitIgnoredFiles: () => void
  showDotfiles: boolean
  onToggleDotfiles: () => void
}

function formatOpenInAppLabel(appName: string): string {
  return translate(
    'auto.components.right.sidebar.FileExplorerToolbar.openInApp',
    'Open in {{app}}',
    {
      app: appName
    }
  )
}

export function FileExplorerToolbar({
  repoName,
  worktreePath,
  connectionId,
  runtimeEnvironmentId,
  ownerUnresolved,
  workspaceId,
  activeEditorFilePath,
  refresh,
  canRefresh,
  canCollapseAll,
  onCollapseAll,
  showGitIgnoredFilesToggle,
  showGitIgnoredFiles,
  onToggleGitIgnoredFiles,
  showDotfiles,
  onToggleDotfiles
}: FileExplorerToolbarProps): React.JSX.Element {
  const t = useTranslate()
  const toggleDotfilesShortcut = useOptionalShortcutLabel('fileExplorer.toggleDotfiles')
  const revealInExplorer = useAppStore((s) => s.revealInExplorer)
  const followActiveFile = useAppStore((s) => s.settings?.fileExplorerFollowActiveFile ?? true)
  const compactFolders = useAppStore((s) => s.settings?.fileExplorerCompactFolders ?? false)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const historyScope =
    ownerUnresolved || connectionId
      ? null
      : currentWorkspaceEditHistoryScope(workspaceId, worktreePath, runtimeEnvironmentId)
  const { hasUndo, hasRedo } = useWorkspaceEditHistoryActions(historyScope)
  const selectOpenedFileLabel = t('fileExplorer.selectOpenedFile', 'Select Opened File')
  return (
    <div className="flex h-8 min-h-8 items-center gap-2 border-b border-border px-2">
      <TextTooltip text={repoName}>
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
          {repoName}
        </span>
      </TextTooltip>
      <TextTooltip text={selectOpenedFileLabel}>
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          aria-label={selectOpenedFileLabel}
          aria-disabled={!activeEditorFilePath || !workspaceId}
          data-ignore-file-explorer-keys="true"
          onClick={() => {
            if (activeEditorFilePath && workspaceId) {
              revealInExplorer(workspaceId, activeEditorFilePath)
            }
          }}
        >
          <LocateFixed className="size-3.5" />
        </Button>
      </TextTooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={cn(
              'text-muted-foreground hover:text-foreground',
              !canCollapseAll && 'cursor-not-allowed opacity-50'
            )}
            aria-label={t(
              'auto.components.right.sidebar.FileExplorerToolbar.6026b16950',
              'Collapse All'
            )}
            aria-disabled={!canCollapseAll}
            // Native disabled buttons suppress Radix tooltip triggers in Chromium.
            onClick={(event) => {
              if (!canCollapseAll) {
                event.preventDefault()
                return
              }
              onCollapseAll()
            }}
          >
            <ListCollapse className="size-3" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          {t('auto.components.right.sidebar.FileExplorerToolbar.6026b16950', 'Collapse All')}
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={cn(
              'text-muted-foreground hover:text-foreground',
              !canRefresh && 'cursor-not-allowed opacity-50'
            )}
            aria-label={t(
              'auto.components.right.sidebar.FileExplorerToolbar.d95e30fe28',
              'Refresh Explorer'
            )}
            aria-disabled={!canRefresh || refresh.isRefreshing}
            disabled={refresh.isRefreshing}
            onClick={(event) => {
              if (!canRefresh) {
                event.preventDefault()
                return
              }
              refresh.handleRefresh()
            }}
          >
            {refresh.showRefreshSpinner ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <RefreshCw className="size-3" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          {t('auto.components.right.sidebar.FileExplorerToolbar.d95e30fe28', 'Refresh Explorer')}
        </TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground hover:text-foreground"
                aria-label={t(
                  'auto.components.right.sidebar.FileExplorerToolbar.31b4c3195d',
                  'More Explorer Actions'
                )}
              >
                <Ellipsis className="size-3" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {t(
              'auto.components.right.sidebar.FileExplorerToolbar.31b4c3195d',
              'More Explorer Actions'
            )}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="min-w-[12rem]">
          {historyScope && hasUndo && (
            <DropdownMenuItem onSelect={() => runWorkspaceEditHistoryAction(historyScope, 'undo')}>
              {t('ideFix.undoLast', 'Undo Last Workspace Edit')}
            </DropdownMenuItem>
          )}
          {historyScope && hasRedo && (
            <DropdownMenuItem onSelect={() => runWorkspaceEditHistoryAction(historyScope, 'redo')}>
              {t('ideFix.redoLast', 'Redo Workspace Edit')}
            </DropdownMenuItem>
          )}
          {workspaceId && !ownerUnresolved && (
            <DropdownMenuItem
              onSelect={() => {
                const workspace = selectedBookmarkWorkspace()
                if (workspace?.worktreeId === workspaceId) {
                  showEditorBookmarks(workspace.scope)
                }
              }}
            >
              {t('editorBookmarks.browse', 'Show Bookmarks…')}
            </DropdownMenuItem>
          )}
          <DropdownMenuCheckboxItem
            checked={followActiveFile}
            onCheckedChange={(checked) =>
              void updateSettings({ fileExplorerFollowActiveFile: checked })
            }
          >
            {t('fileExplorer.followActiveFile', 'Always Select Opened File')}
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={showDotfiles} onCheckedChange={onToggleDotfiles}>
            {t('auto.components.right.sidebar.FileExplorerToolbar.78f133232c', 'Show Dotfiles')}
            {toggleDotfilesShortcut ? (
              <DropdownMenuShortcut>{toggleDotfilesShortcut}</DropdownMenuShortcut>
            ) : null}
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={compactFolders}
            onCheckedChange={(checked) =>
              void updateSettings({ fileExplorerCompactFolders: checked })
            }
          >
            {t('fileExplorer.compactFolders', 'Compact Folders')}
          </DropdownMenuCheckboxItem>
          <FileExplorerSortMenu />
          {showGitIgnoredFilesToggle ? (
            <DropdownMenuCheckboxItem
              checked={showGitIgnoredFiles}
              onCheckedChange={onToggleGitIgnoredFiles}
            >
              {t(
                'auto.components.right.sidebar.FileExplorerToolbar.d238264654',
                'Show Git Ignored Files'
              )}
            </DropdownMenuCheckboxItem>
          ) : null}
          <DropdownMenuSeparator />
          <WorktreeOpenInMenuItems
            worktreePath={worktreePath}
            connectionId={connectionId}
            runtimeEnvironmentId={runtimeEnvironmentId}
            ownerUnresolved={ownerUnresolved}
            workspace={workspaceId ? { workspaceId } : null}
            formatLabel={formatOpenInAppLabel}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
