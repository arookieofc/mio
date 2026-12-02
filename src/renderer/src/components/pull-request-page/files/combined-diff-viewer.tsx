import { usePRFilesIdentity } from './use-pr-files-identity'
import { githubCommentImageUploadAddress } from '@/components/github/github-comment-image-upload-address'
import {
  combinedDiffViewportAttributes,
  combinedDiffRowAttributes
} from '@/components/editor/combined-diff/scroll-viewport/combined-diff-viewport'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { editor as monacoEditor } from 'monaco-editor'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useDocumentDarkTheme } from '@/hooks/theme/use-document-dark-theme'
import { DiffSectionItem } from '@/components/editor/diff/sections/DiffSectionItem'
import { CombinedDiffFileTree } from '../../editor/combined-diff/browse-files/combined-diff-file-tree'
import { useCombinedDiffSectionIndexMap } from '../../editor/combined-diff/resolve-changes/use-combined-diff-section-index-map'
import { handleCombinedDiffFileTreeNavigation } from '../../editor/combined-diff/browse-files/combined-diff-file-tree-navigation'
import { getDiffSectionRowEstimatedHeight } from '@/components/editor/diff/sections/diff-section-layout'
import type { DiffSection } from '@/components/editor/diff/sections/diff-section-types'
import type { DiffSectionLineComment } from '@/components/editor/diff/sections/diff-section-item-props'
import type { CombinedDiffFileTreeEntry } from '../../editor/combined-diff/resolve-changes/combined-diff-section-identity'
import { PRViewedCheckbox } from '@/components/github/PRViewedCheckbox'
import { isPRFileViewed } from '@/components/github/pr-file-content-size'
import {
  PR_DIFF_OVERSCAN,
  getPRFileSectionKey,
  type PRFilesCombinedDiffViewerProps
} from '@/components/github/pr-file-diff-mapping'
import { prFilesDiffScrollTopCache, prFilesDiffViewStateCache } from '../cache/files-diff-view'
import { PRFilesDiffToolbar } from './toolbar'
import { usePendingPRReview } from '../reviews/pending-review'
import { addPullRequestLineComment } from './line-comment'
import { usePRFileSectionLoader } from './section-loader'
import { usePRFilesDiffViewPersistence } from './view-restore'
import { buildInlineReviewComments, buildPendingInlineReviewComments } from './inline-comments'
import { usePRFileSectionHeights } from './section-heights'
import { usePRFileActiveSection } from './active-section'
import { canUseGitHubRepoContext } from '@/lib/work-items/github/github-source-runtime-context'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import type { GitHubPRCommit } from '../../../../../shared/github/work-items/work-item-types'

export function PRFilesCombinedDiffViewer({
  files,
  comments,
  repoPath,
  repoId,
  sourceContext,
  prNumber,
  prRepo,
  prUrl,
  commitSelector,
  historicalCommit,
  reviewScopeKey,
  headSha,
  baseSha,
  pendingViewedPaths,
  onCommentAdded,
  onViewedChange,
  onReviewSubmitted
}: PRFilesCombinedDiffViewerProps & {
  commitSelector?: React.ReactNode
  historicalCommit?: GitHubPRCommit
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const isDark = useDocumentDarkTheme()
  const pendingReview = usePendingPRReview(historicalCommit ? '' : (reviewScopeKey ?? ''), headSha)
  const canComment = !historicalCommit && canUseGitHubRepoContext(repoPath, sourceContext)
  const canReview = !!onReviewSubmitted && canComment
  const { entries, fileByPath, entrySignature, viewStateKey } = usePRFilesIdentity({
    files,
    repoId,
    repoPath,
    prNumber,
    prRepo,
    headSha,
    baseSha,
    sourceContext,
    commitOid: historicalCommit?.oid
  })
  // Why: an inline arrow here re-keys every mounted row's comment decorator on every render.
  const getCommentableLineNumbers = useCallback(
    (section: DiffSection): readonly number[] | undefined =>
      fileByPath.get(section.path)?.reviewCommentLineNumbers,
    [fileByPath]
  )
  const getCommentableOriginalLineNumbers = useCallback(
    (section: DiffSection) => fileByPath.get(section.path)?.reviewCommentLeftLineNumbers,
    [fileByPath]
  )
  const inlineReviewComments = useMemo(
    () => [
      ...buildInlineReviewComments(comments, repoId, prNumber, intlLocale),
      ...buildPendingInlineReviewComments(pendingReview.comments, repoId, prNumber)
    ],
    [comments, intlLocale, pendingReview.comments, prNumber, repoId]
  )
  const [sections, setSections] = useState<DiffSection[]>([])
  const [sideBySide, setSideBySide] = useState(false)
  const [fileTreeCollapsed, setFileTreeCollapsed] = useState(false)
  const [sectionHeights, setSectionHeights] = usePRFileSectionHeights(entrySignature)
  const [activeTreeSectionKey, setActiveTreeSectionKey] = usePRFileActiveSection(entrySignature)
  // Why: short virtualizer-key token; entrySignature serializes every file and would be copied into every item key.
  const [entryRevision, setEntryRevision] = useState(0)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const pendingRestoreScrollTopRef = useRef<number | null>(null)
  const loadedIndicesRef = useRef<Set<number>>(new Set())
  const loadingIndicesRef = useRef<Set<number>>(new Set())
  const sectionsRef = useRef<DiffSection[]>([])
  const generationRef = useRef(0)
  const modifiedEditorsRef = useRef<Map<number, monacoEditor.IStandaloneCodeEditor>>(new Map())
  const handleSectionSaveRef = useRef<(index: number) => Promise<void>>(async () => {})
  // Viewed-state refreshes replace the file array without changing which sections need loading.
  const readSectionEntries = React.useEffectEvent(() => entries)
  useLayoutEffect(() => {
    // Why: keep the loader/navigation callbacks reading the latest sections without a render-phase ref write.
    sectionsRef.current = sections
  })

  useEffect(() => {
    // Why: bump generation so stale async diff loads from the previous view can't patch the restored sections.
    generationRef.current += 1
    setEntryRevision((revision) => revision + 1)
    const cached = prFilesDiffViewStateCache.get(viewStateKey)
    if (cached && cached.entrySignature === entrySignature) {
      const restoredSections = cached.sections
      loadedIndicesRef.current = new Set(
        cached.loadedIndices.filter((index) => !restoredSections[index]?.loading)
      )
      loadingIndicesRef.current.clear()
      setSections(restoredSections)
      setSectionHeights(cached.sectionHeights)
      setSideBySide(cached.sideBySide)
      setFileTreeCollapsed(cached.fileTreeCollapsed)
      setActiveTreeSectionKey(cached.activeTreeSectionKey)
      pendingRestoreScrollTopRef.current =
        prFilesDiffScrollTopCache.get(viewStateKey) ?? cached.scrollTop
      return
    }

    loadedIndicesRef.current.clear()
    loadingIndicesRef.current.clear()
    pendingRestoreScrollTopRef.current = prFilesDiffScrollTopCache.get(viewStateKey) ?? null
    setSections(
      readSectionEntries().map((entry) => ({
        key: getPRFileSectionKey(entry.path),
        path: entry.path,
        oldPath: entry.oldPath,
        status: entry.status,
        added: entry.added,
        removed: entry.removed,
        originalContent: '',
        modifiedContent: '',
        collapsed: false,
        loading: true,
        error: undefined,
        dirty: false,
        diffResult: null,
        largeDiffRenderLimit: null
      }))
    )
  }, [entrySignature, setActiveTreeSectionKey, setSectionHeights, viewStateKey])

  const { loadSection, retrySection, toggleSection, setAllSectionsCollapsed } =
    usePRFileSectionLoader({
      sectionsRef,
      loadedIndicesRef,
      loadingIndicesRef,
      generationRef,
      fileByPath,
      repoPath,
      repoId,
      sourceContext,
      prNumber,
      prRepo,
      headSha,
      baseSha,
      setSections,
      setSectionHeights
    })

  const allSectionsCollapsed = sections.length > 0 && sections.every((section) => section.collapsed)
  const sectionIndexByKey = useCombinedDiffSectionIndexMap({ entrySignature, sections })
  const visibleActiveTreeSectionKey =
    activeTreeSectionKey && sectionIndexByKey.has(activeTreeSectionKey)
      ? activeTreeSectionKey
      : null
  const viewedSectionKeys = useMemo(
    () => new Set(files.filter(isPRFileViewed).map((file) => getPRFileSectionKey(file.path))),
    [files]
  )

  const virtualizer = useVirtualizer({
    count: sections.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: (index) => {
      const section = sections[index]
      if (!section) {
        return 88
      }
      return getDiffSectionRowEstimatedHeight(section, sectionHeights[index])
    },
    overscan: PR_DIFF_OVERSCAN,
    getItemKey: (index) => {
      const section = sections[index]
      return section
        ? `${section.key}:${section.collapsed ? 'collapsed' : 'expanded'}:${entryRevision}`
        : `${index}:${entryRevision}`
    }
  })

  useLayoutEffect(() => {
    virtualizer.measure()
  }, [sideBySide, virtualizer])

  usePRFilesDiffViewPersistence({
    sections,
    entriesLength: entries.length,
    viewStateKey,
    entrySignature,
    sectionHeights,
    sideBySide,
    fileTreeCollapsed,
    activeTreeSectionKey: visibleActiveTreeSectionKey,
    loadedIndicesRef,
    scrollContainerRef,
    pendingRestoreScrollTopRef
  })

  const handleTreeNavigate = useCallback(
    (entry: CombinedDiffFileTreeEntry) => {
      const navigatedIndex = handleCombinedDiffFileTreeNavigation({
        mode: 'commit',
        entry,
        sections: sectionsRef.current,
        sectionIndexByKey,
        toggleSection,
        scrollToIndex: (index) => virtualizer.scrollToIndex(index, { align: 'start' })
      })
      if (navigatedIndex !== null) {
        setActiveTreeSectionKey(sectionsRef.current[navigatedIndex]?.key ?? null)
      }
    },
    [sectionIndexByKey, setActiveTreeSectionKey, toggleSection, virtualizer]
  )

  const openFilesOnGitHub = useCallback(() => {
    openAppHttpLink(historicalCommit?.url ?? `${prUrl.replace(/\/$/, '')}/files`)
  }, [prUrl, historicalCommit?.url])

  const handleAddLineComment = useCallback(
    async (section: DiffSection, comment: DiffSectionLineComment) =>
      addPullRequestLineComment({
        headSha,
        section,
        ...comment,
        repoPath,
        repoId,
        sourceContext,
        prNumber,
        prRepo,
        onCommentAdded
      }),
    [headSha, onCommentAdded, prNumber, prRepo, repoId, repoPath, sourceContext]
  )
  const { addComment } = pendingReview
  const stageLineComment = useCallback(
    (section: DiffSection, { lineNumber, startLine, side, body }: DiffSectionLineComment) =>
      addComment({ path: section.path, line: lineNumber, startLine, side, body }),
    [addComment]
  )

  const renderViewedCheckbox = useCallback(
    (section: DiffSection) => {
      const file = fileByPath.get(section.path)
      if (!file) {
        return null
      }
      const viewed = isPRFileViewed(file)
      const pending = pendingViewedPaths.has(file.path)
      return (
        <PRViewedCheckbox
          checked={viewed}
          pending={pending}
          filePath={file.path}
          onToggle={() => {
            if (!pending) {
              void onViewedChange(file.path, !viewed)
            }
          }}
        />
      )
    },
    [fileByPath, onViewedChange, pendingViewedPaths]
  )

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <PRFilesDiffToolbar
        commitSelector={commitSelector}
        showViewedProgress={!historicalCommit}
        files={files}
        fileTreeCollapsed={fileTreeCollapsed}
        allSectionsCollapsed={allSectionsCollapsed}
        sideBySide={sideBySide}
        onShowFileTree={() => setFileTreeCollapsed(false)}
        onToggleAllCollapsed={() => setAllSectionsCollapsed(!allSectionsCollapsed)}
        onToggleSideBySide={() => setSideBySide((prev) => !prev)}
        review={
          canReview
            ? {
                repoPath,
                repoId,
                sourceContext,
                prNumber,
                prRepo,
                commitId: headSha,
                pendingComments: pendingReview.comments,
                onRemovePending: pendingReview.removeComment,
                onPendingSubmitted: pendingReview.clearSubmitted,
                onSubmitted: onReviewSubmitted
              }
            : undefined
        }
      />
      {files.length === 0 && (
        <div className="px-4 py-10 text-center text-sm text-muted-foreground">
          {t('auto.components.PullRequestPage.6ad2c1ab9c', 'No files changed.')}
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <CombinedDiffFileTree
          mode="commit"
          worktreePath={repoPath}
          entries={entries}
          sectionIndexByKey={sectionIndexByKey}
          activeSectionKey={visibleActiveTreeSectionKey}
          viewedSectionKeys={viewedSectionKeys}
          collapsed={fileTreeCollapsed}
          onCollapsedChange={setFileTreeCollapsed}
          onNavigate={handleTreeNavigate}
        />
        <div
          {...combinedDiffViewportAttributes}
          ref={scrollContainerRef}
          className="min-w-0 flex-1 overflow-auto scrollbar-editor"
        >
          <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const section = sections[virtualItem.index]
              if (!section) {
                return null
              }
              return (
                <div
                  key={virtualItem.key}
                  {...combinedDiffRowAttributes}
                  data-index={virtualItem.index}
                  ref={virtualizer.measureElement}
                  className="absolute left-0 top-0 w-full"
                  style={{ top: `${virtualItem.start}px` }}
                >
                  <DiffSectionItem
                    section={section}
                    index={virtualItem.index}
                    isBranchMode={false}
                    sideBySide={sideBySide}
                    isDark={isDark}
                    sectionHeight={sectionHeights[virtualItem.index]}
                    worktreeId={canComment ? `github-pr:${repoId}:${prNumber}` : undefined}
                    inlineComments={inlineReviewComments}
                    loadSection={loadSection}
                    retrySection={retrySection}
                    toggleSection={toggleSection}
                    openSection={openFilesOnGitHub}
                    openSectionTitle={t(
                      'auto.components.GitHubItemDialog.85a2b66f54',
                      'Open files on GitHub'
                    )}
                    renderHeaderTrailingContent={
                      historicalCommit ? undefined : renderViewedCheckbox
                    }
                    imageUploadAddress={() =>
                      githubCommentImageUploadAddress({
                        repoPath,
                        repoId,
                        sourceContext,
                        type: 'pr',
                        prRepo
                      })
                    }
                    onAddLineComment={canComment ? handleAddLineComment : undefined}
                    onStageLineComment={
                      canReview && reviewScopeKey && headSha ? stageLineComment : undefined
                    }
                    hasPendingReview={pendingReview.comments.length > 0}
                    addLineCommentLabel={t(
                      'auto.components.GitHubItemDialog.bf43425540',
                      'Comment'
                    )}
                    addLineCommentPlaceholder={t(
                      'auto.components.GitHubItemDialog.86d84a17ca',
                      'Add a review comment'
                    )}
                    getCommentableLineNumbers={getCommentableLineNumbers}
                    getCommentableOriginalLineNumbers={getCommentableOriginalLineNumbers}
                    setSectionHeights={setSectionHeights}
                    setSections={setSections}
                    modifiedEditorsRef={modifiedEditorsRef}
                    handleSectionSaveRef={handleSectionSaveRef}
                  />
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
