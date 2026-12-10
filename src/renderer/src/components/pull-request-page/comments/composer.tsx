import { useGitHubCommentSubmission } from '@/components/github/use-github-comment-submission'
import { githubCommentImageUploadAddress } from '@/components/github/github-comment-image-upload-address'
import React, { useCallback, useRef, useState } from 'react'
import { LoaderCircle, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { GitHubMarkdownComposerPreviewPane } from '@/components/github/github-markdown-composer-preview-pane'
import { cn } from '@/lib/class-names'
import { isScreenSubmitShortcut } from '@/lib/keyboard/screen-submit-shortcut'
import { useTranslate } from '@/i18n/use-translate'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import { isDefaultGitHubHost } from '../../../../../shared/github/repositories/repository-identity-key'
import type { PRComment } from '../../../../../shared/github/comments/comment-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { MentionOption } from '../page-types'
import { MentionTextarea } from '../mentions/textarea'

export function GHCommentComposer({
  className,
  repoPath,
  repoId,
  sourceContext,
  issueNumber,
  itemType,
  prRepo,
  mentionOptions,
  mentionError,
  onCommentAdded
}: {
  className?: string
  repoPath: string
  repoId?: string | null
  sourceContext?: TaskSourceContext | null
  issueNumber: number
  itemType: 'issue' | 'pr'
  prRepo?: GitHubOwnerRepo | null
  mentionError?: string | null
  mentionOptions: MentionOption[]
  onCommentAdded: (comment: PRComment) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [activeTab, setActiveTab] = useState('write')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const autoGrow = useCallback(() => {
    const el = textareaRef.current
    if (!el) {
      return
    }
    el.style.height = 'auto'
    el.style.height = `${Math.max(80, Math.min(el.scrollHeight, 240))}px`
  }, [])

  const onSubmitted = useCallback(() => {
    setActiveTab('write')
    requestAnimationFrame(autoGrow)
  }, [autoGrow])
  const { body, setBody, submitting, images, handleSubmit, canSubmitComment } =
    useGitHubCommentSubmission({
      surface: 'pull-request-page',
      repoPath,
      repoId,
      sourceContext,
      issueNumber,
      itemType,
      prRepo,
      onCommentAdded,
      onSubmitted
    })

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (isScreenSubmitShortcut(e)) {
        e.preventDefault()
        handleSubmit()
      }
    },
    [handleSubmit]
  )

  return (
    <div className={cn('min-w-0', className)}>
      <CommentMarkdownTabs
        body={body}
        githubRepo={prRepo}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab)
          if (tab === 'write') {
            requestAnimationFrame(autoGrow)
          }
        }}
      >
        <MentionTextarea
          imageUpload={{
            address: githubCommentImageUploadAddress({
              repoPath,
              repoId,
              sourceContext,
              type: itemType,
              prRepo
            }),
            onPending: images.onPending,
            enabled: !submitting
          }}
          textareaRef={textareaRef}
          value={body}
          onValueChange={(nextValue) => {
            setBody(nextValue)
            requestAnimationFrame(autoGrow)
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('auto.components.PullRequestPage.d2030fc8cd', 'Add a comment…')}
          rows={4}
          mentionOptions={mentionOptions}
          mentionError={mentionError}
          wrapperClassName="flex min-h-20 w-full items-stretch"
          className="scrollbar-sleek block h-20 max-h-[240px] min-h-20 w-full resize-none overflow-y-auto rounded-md border border-input bg-card px-3 py-2 text-[13px] leading-5 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </CommentMarkdownTabs>
      <div className="mt-2 flex justify-end">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              onClick={handleSubmit}
              disabled={!canSubmitComment || submitting || images.pending}
              aria-label={t('auto.components.PullRequestPage.161d91ef02', 'Send comment')}
            >
              {submitting ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t('auto.components.PullRequestPage.161d91ef02', 'Send comment')}
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

export function CommentMarkdownTabs({
  body,
  githubRepo,
  activeTab,
  onTabChange,
  children
}: {
  body: string
  githubRepo?: GitHubOwnerRepo | null
  activeTab: string
  onTabChange: (tab: string) => void
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  // The reference renderer builds github.com links.
  const previewGitHubRepo = githubRepo && isDefaultGitHubHost(githubRepo.host) ? githubRepo : null

  return (
    <Tabs className="min-w-0" value={activeTab} onValueChange={onTabChange}>
      <TabsList
        aria-label={t('auto.components.PullRequestPage.commentEditorTabs', 'Comment editor')}
        size="sm"
        variant="line"
      >
        <TabsTrigger value="write">
          {t('auto.components.github.GitHubMarkdownComposer.c91f0a2b14', 'Write')}
        </TabsTrigger>
        <TabsTrigger value="preview">
          {t('auto.components.github.GitHubMarkdownComposer.d82b1e3f05', 'Preview')}
        </TabsTrigger>
      </TabsList>
      {/* Keep the textarea mounted so previewing cannot cancel in-flight uploads. */}
      <TabsContent value="write" forceMount hidden={activeTab !== 'write'} tabIndex={-1}>
        {children}
      </TabsContent>
      <TabsContent value="preview" className="group/preview min-w-0">
        <div className="rounded-md border border-input bg-card group-focus-visible/preview:ring-1 group-focus-visible/preview:ring-ring">
          <GitHubMarkdownComposerPreviewPane
            value={body}
            minHeightClassName="min-h-20"
            previewGithubRepo={previewGitHubRepo}
          />
        </div>
      </TabsContent>
    </Tabs>
  )
}
