import { useRef } from 'react'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { SourceControlGitGraph } from './source-control-git-graph'
import { SourceControlBranchPicker } from '../branches/SourceControlBranchPicker'
import { BulkActionBar } from '../commit/bulk-action-bar'
import { SourceControlHeaderToolbar } from './header-toolbar'
import { SourceControlNotesShelf } from '../notes/notes-shelf'
import { SourceControlPanelContent } from './panel-content'
import { SourceControlPanelDialogs } from './panel-dialogs'
import { SourceControlChangeScopeBar } from './change-scope-bar'
import type { SourceControlPanelReadyProps } from './panel-props'
import { cn } from '@/lib/class-names'
import {
  SourceControlHeaderOverflowMenu,
  type SourceControlPanelActions
} from './header-overflow-menu'
import { useSourceControlScope } from './worktree-scope'
import { SourceControlOperationRow } from './panel-operation-row'

export function SourceControlPanelReady(props: SourceControlPanelReadyProps) {
  const { activeRepo, activeWorktree, currentWorktreeId, model, worktreePath } = props
  const {
    activeWorktreeId,
    branchLineTotal,
    branchSummary,
    collapsedSections,
    bulkStagePaths,
    bulkUnstagePaths,
    clearSelection,
    compareBaseRef,
    deleteDiffComment,
    diffCommentCount,
    diffCommentsCopied,
    diffCommentsExpanded,
    diffCommentsForActive,
    filterExpanded,
    filterQuery,
    gitIdentityDisplay,
    handleBulkStage,
    handleBulkUnstage,
    handleCopyDiffComments,
    handleCreatePrHeaderClick,
    handleOpenComment,
    handleRelinkSuppressedGitHubPR,
    handleSourceControlKeyDown,
    handleToggleSourceControlViewMode,
    hostedReview,
    isCreatePrIntentInFlight,
    isCreatingPr,
    isExecutingBulk,
    openHostedReviewInChecks,
    isBranchVisible,
    prGenerating,
    isGitHistoryVisible,
    refreshBranchCompare,
    toggleSection,
    selectedKeys,
    setBaseRefDialogOpen,
    setDiffCommentsExpanded,
    setFileListScrollElement,
    setFilterExpanded,
    setFilterQuery,
    setPendingDiffCommentsClear,
    setSourceControlRoot,
    settings,
    sourceControlViewMode,
    suppressedGitHubPRState,
    visibleCreatePrHeaderAction
  } = model
  const scope = useSourceControlScope()
  const embedded = scope !== null
  const executionHostId = scope?.executionHostId ?? getRepoExecutionHostId(activeRepo)
  const graphDisclosure = useRef<HTMLButtonElement>(null)
  const graphCollapsed = collapsedSections.has('git-graph')
  const toggleGraph = () => toggleSection('git-graph')
  const showGraph = () => {
    if (graphCollapsed) {
      toggleGraph()
    }
    graphDisclosure.current?.scrollIntoView({ block: 'nearest' })
  }
  const panelActions: SourceControlPanelActions = {
    sourceControlViewMode,
    viewModeToggleDisabled: settings === null,
    onToggleViewMode: handleToggleSourceControlViewMode,
    onChangeBaseRef: () => setBaseRefDialogOpen(true),
    onRefreshBranchCompare: () => void refreshBranchCompare(),
    branchCompareRefreshDisabled: !branchSummary || branchSummary.status === 'loading',
    diffCommentCount,
    onExpandNotes: () => setDiffCommentsExpanded(true),
    onOpenGitGraph: isGitHistoryVisible ? showGraph : undefined,
    gitGraphDisabled: false
  }
  const filter = {
    filterQuery,
    filterExpanded,
    onFilterQueryChange: setFilterQuery,
    onFilterExpandedChange: setFilterExpanded
  }

  // Sits under the commit composer, so it renders inside the scrolling content.
  const fileListHeader = isGitHistoryVisible ? (
    <SourceControlChangeScopeBar
      {...props}
      graphSupported
      onOpenGitGraph={showGraph}
      filter={embedded ? null : filter}
      overflowMenu={
        embedded ? null : (
          <SourceControlHeaderOverflowMenu panelActions={panelActions} triggerClassName="size-5" />
        )
      }
    />
  ) : null

  return (
    <>
      <div
        ref={setSourceControlRoot}
        className={
          model.scope
            ? 'relative flex flex-col overflow-hidden'
            : 'relative flex h-full flex-col overflow-hidden'
        }
        onKeyDown={handleSourceControlKeyDown}
      >
        <SourceControlHeaderToolbar
          headControl={
            gitIdentityDisplay?.kind === 'branch' ? (
              <SourceControlBranchPicker model={model} />
            ) : undefined
          }
          {...filter}
          visibleCreatePrHeaderAction={visibleCreatePrHeaderAction}
          hostedReview={hostedReview}
          isCreatePrIntentInFlight={isCreatePrIntentInFlight}
          isCreatingPr={isCreatingPr || prGenerating}
          onCreatePrHeaderClick={handleCreatePrHeaderClick}
          onOpenHostedReviewInChecks={openHostedReviewInChecks}
          suppressedGitHubPRNumber={
            suppressedGitHubPRState?.status === 'matched' ? suppressedGitHubPRState.number : null
          }
          onRelinkSuppressedGitHubPR={handleRelinkSuppressedGitHubPR}
          panelActions={panelActions}
          onRefreshBranchCompare={panelActions.onRefreshBranchCompare}
          branchSummary={branchSummary}
          branchLineTotal={branchLineTotal}
          compareBaseRef={compareBaseRef}
          headDisplay={gitIdentityDisplay}
          operationRow={
            model.conflictOperation === 'unknown' ? null : (
              <SourceControlOperationRow model={model} worktreeId={currentWorktreeId} />
            )
          }
          toolsInFileListHeader={isGitHistoryVisible}
        />

        {activeWorktreeId && worktreePath && diffCommentCount > 0 && (
          <SourceControlNotesShelf
            activeWorktreeId={activeWorktreeId}
            diffCommentsForActive={diffCommentsForActive}
            diffCommentCount={diffCommentCount}
            diffCommentsExpanded={diffCommentsExpanded}
            setDiffCommentsExpanded={setDiffCommentsExpanded}
            diffCommentsCopied={diffCommentsCopied}
            handleCopyDiffComments={handleCopyDiffComments}
            setPendingDiffCommentsClear={setPendingDiffCommentsClear}
            deleteDiffComment={deleteDiffComment}
            handleOpenComment={handleOpenComment}
          />
        )}

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={setFileListScrollElement}
            className={cn(
              // Focused controls after the sticky file-list header scroll clear of it. Sections stay
              // direct children: the virtualized lists re-measure their offset from scroller children.
              'relative flex flex-1 flex-col overflow-auto scrollbar-sleek pt-1 [&>[data-file-list-header]~*_*]:scroll-mt-[38px]',
              // Scroll anchoring would re-anchor to a vanished result row and move the stuck filter input.
              !embedded && (filterExpanded || filterQuery.trim()) && '[overflow-anchor:none]'
            )}
            style={{ paddingBottom: selectedKeys.size > 0 ? 50 : undefined }}
          >
            <SourceControlPanelContent {...props} fileListHeader={fileListHeader} />
          </div>

          {selectedKeys.size > 0 && (
            <BulkActionBar
              selectedCount={selectedKeys.size}
              stageableCount={bulkStagePaths.length}
              unstageableCount={bulkUnstagePaths.length}
              onStage={handleBulkStage}
              onUnstage={handleBulkUnstage}
              onClear={clearSelection}
              isExecuting={isExecutingBulk}
            />
          )}
        </div>

        {isGitHistoryVisible && (
          <SourceControlGitGraph
            key={JSON.stringify([
              currentWorktreeId,
              executionHostId,
              worktreePath,
              activeWorktree.instanceId
            ])}
            worktreeId={currentWorktreeId}
            executionHostId={executionHostId}
            active={isBranchVisible}
            embedded={embedded}
            collapsed={graphCollapsed}
            onToggle={toggleGraph}
            disclosureRef={graphDisclosure}
            actions={{
              onOpenCommit: model.openHistoryCommitDiff,
              onOpenCommitFile: model.openCommitFile,
              onLoadCommitFiles: model.loadCommitFiles,
              onCommitAction: model.handleCommitAction
            }}
          />
        )}
      </div>

      <SourceControlPanelDialogs {...props} />
    </>
  )
}
