import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { GitStatusEntry } from '../../../../../../shared/git/status/git-status-types'
import {
  buildGitStatusSourceControlTree,
  compactSourceControlTree,
  flattenSourceControlTree
} from '../../../../../../shared/source-control/listing/source-control-tree'
import type { GitStatusSourceControlTreeNode } from './directory-action-paths'
import { getSourceControlDirectoryActionPaths } from './directory-action-paths'
import { SourceControlTreeDirectoryRow } from './tree-directory-rows'
import { UncommittedEntryRow } from './uncommitted-entry-row'

function entry(
  path: string,
  status: GitStatusEntry['status'],
  area: GitStatusEntry['area'] = 'unstaged',
  added?: number,
  removed?: number
): GitStatusEntry {
  return { path, status, area, added, removed }
}

const ENTRIES: GitStatusEntry[] = [
  entry('README.md', 'modified', 'unstaged', 12, 4),
  entry('package.json', 'modified', 'unstaged', 2, 1),
  entry(
    'src/components/editor/combined-diff/CombinedDiffViewer.tsx',
    'modified',
    'unstaged',
    128,
    46
  ),
  entry(
    'src/components/editor/combined-diff/combined-diff-toolbar.tsx',
    'modified',
    'unstaged',
    8,
    2
  ),
  entry(
    'src/components/right-sidebar/source-control/panel/panel.tsx',
    'modified',
    'unstaged',
    34,
    11
  ),
  entry(
    'src/components/right-sidebar/source-control/panel/header-toolbar.tsx',
    'renamed',
    'unstaged',
    60,
    20
  ),
  entry(
    'src/components/right-sidebar/source-control/listing/uncommitted-entry-row.tsx',
    'modified',
    'unstaged',
    19,
    7
  ),
  entry(
    'src/components/right-sidebar/source-control/listing/tree-directory-rows.tsx',
    'modified',
    'unstaged',
    5,
    5
  ),
  entry(
    'src/components/right-sidebar/source-control/listing/section-file-list.tsx',
    'modified',
    'unstaged',
    1,
    0
  ),
  entry('src/shared/git/status/git-status-labels.ts', 'modified', 'unstaged', 3, 1),
  entry('src/shared/git/status/git-status-types.ts', 'modified', 'unstaged', 10, 2),
  entry('src/shared/source-control/listing/source-control-tree.ts', 'deleted', 'unstaged', 0, 220),
  entry('src/renderer/src/assets/main.css', 'modified', 'unstaged', 8, 8),
  entry('scripts/ci/new-gate-script.mjs', 'added', 'unstaged', 140, 0),
  entry('tests/fixtures/sample-project/.gitkeep', 'untracked', 'unstaged')
]

function noop() {}
async function noopAsync() {}

function renderRows(nodes: GitStatusSourceControlTreeNode[], collapsed: ReadonlySet<string>) {
  return flattenSourceControlTree(nodes, collapsed).map((node) => {
    if (node.type === 'directory') {
      return (
        <SourceControlTreeDirectoryRow
          key={node.key}
          node={node as never}
          actionPaths={getSourceControlDirectoryActionPaths(node as never)}
          hideBulkActions={false}
          isExecutingBulk={false}
          isCollapsed={collapsed.has(node.key)}
          onToggle={noop}
          onRequestDiscardPaths={noop}
          onStagePaths={noopAsync}
          onUnstagePaths={noopAsync}
        />
      )
    }
    return (
      <UncommittedEntryRow
        key={node.key}
        entryKey={node.key}
        entry={node.entry}
        currentWorktreeId="fixture"
        worktreePath="/repo"
        depth={node.depth}
        showPathHint={false}
        onRevealInExplorer={noop}
        onOpen={noop}
        onStage={noopAsync}
        onResolveConflict={noopAsync}
        onUnstage={noopAsync}
        onDiscard={noop}
        commentCount={node.entry.path.endsWith('panel.tsx') ? 2 : 0}
      />
    )
  })
}

export const changesTree = defineFixture({
  width: 340,
  render: () => {
    const roots = compactSourceControlTree(
      buildGitStatusSourceControlTree('unstaged', ENTRIES)
    ) as GitStatusSourceControlTreeNode[]
    return (
      <div className="bg-background">
        <div className="border-b border-border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
          Changes
        </div>
        <div className="py-1">{renderRows(roots, new Set())}</div>
      </div>
    )
  }
})

export const changesTreeCollapsedDir = defineFixture({
  width: 340,
  render: () => {
    const roots = compactSourceControlTree(
      buildGitStatusSourceControlTree('unstaged', ENTRIES)
    ) as GitStatusSourceControlTreeNode[]
    const collapsed = new Set(roots.filter((n) => n.type === 'directory').map((n) => n.key))
    return (
      <div className="bg-background">
        <div className="border-b border-border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
          Changes
        </div>
        <div className="py-1">{renderRows(roots, collapsed)}</div>
      </div>
    )
  }
})
