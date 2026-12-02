import React, { useCallback, useState } from 'react'
import { LoaderCircle, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useMountedRef } from '@/hooks/useMountedRef'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { GitHubMarkdownComposer } from '@/components/github/GitHubMarkdownComposer'
import { githubCommentImageUploadAddress } from '@/components/github/github-comment-image-upload-address'
import { useGitHubImagePending } from '@/components/github/use-github-image-uploads'
import {
  getCommentBodySubmitState,
  hasBoundedCommentBodyText
} from '@/lib/source-control/review/comments/comment-body-submit-state'
import { addIssueCommentForRepo } from '@/components/github/github-work-item-comment-mutations'
import type { PRComment } from '../../../../../shared/github/comments/comment-types'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import { isDefaultGitHubHost } from '../../../../../shared/github/repositories/repository-identity-key'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'

export function GHCommentComposer({
  className,
  repoPath,
  repoId,
  sourceContext,
  issueNumber,
  itemType,
  prRepo,
  onCommentAdded
}: {
  className?: string
  repoPath: string
  repoId?: string | null
  sourceContext?: TaskSourceContext | null
  issueNumber: number
  itemType: 'issue' | 'pr'
  prRepo?: GitHubOwnerRepo | null
  onCommentAdded: (comment: PRComment) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [body, setBody] = useState('')
  const [draftVersion, setDraftVersion] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const images = useGitHubImagePending()
  const mountedRef = useMountedRef()

  const handleSubmit = useCallback(async () => {
    if (submitting || images.pendingRef.current) {
      return
    }
    const bodyState = getCommentBodySubmitState(body)
    if (bodyState.status === 'empty') {
      return
    }
    if (bodyState.status === 'too-large-leading-whitespace') {
      toast.error(
        translate(
          'auto.components.GitHubItemDialog.commentTooLarge',
          'Comment is too large to submit safely.'
        )
      )
      return
    }
    setSubmitting(true)
    try {
      const result = await addIssueCommentForRepo({
        repoPath,
        repoId: repoId ?? undefined,
        sourceContext,
        number: issueNumber,
        body: bodyState.body,
        type: itemType,
        prRepo
      })
      if (result.ok) {
        onCommentAdded(result.comment)
      }
      if (!mountedRef.current) {
        return
      }
      if (result.ok) {
        setBody('')
        setDraftVersion((version) => version + 1)
        // Why: use GitHub's returned comment so the optimistic row shows the real login/avatar immediately.
      } else {
        toast.error(
          codeHostErrorText(result) ??
            translate('auto.components.GitHubItemDialog.082515176a', 'Failed to add comment')
        )
      }
    } catch (err) {
      if (mountedRef.current) {
        toast.error(
          err instanceof Error
            ? err.message
            : translate('auto.components.GitHubItemDialog.082515176a', 'Failed to add comment')
        )
      }
    } finally {
      if (mountedRef.current) {
        setSubmitting(false)
      }
    }
  }, [
    body,
    submitting,
    images.pendingRef,
    mountedRef,
    repoPath,
    repoId,
    sourceContext,
    issueNumber,
    itemType,
    prRepo,
    onCommentAdded
  ])
  const canSubmitComment = hasBoundedCommentBodyText(body)

  return (
    <div className={cn('github-issue-comment-composer', className)}>
      <GitHubMarkdownComposer
        key={draftVersion}
        layout="tabbed"
        previewGithubRepo={isDefaultGitHubHost(prRepo?.host) ? prRepo : null}
        className="[&_.github-markdown-composer-tabbar-toolbar]:justify-end-safe!"
        imageUploadAddress={githubCommentImageUploadAddress({
          repoPath,
          repoId,
          sourceContext,
          type: itemType,
          prRepo
        })}
        onImageUploadPendingChange={images.onPending}
        value={body}
        onChange={setBody}
        placeholder={t('auto.components.GitHubItemDialog.c5c117270e', 'Add a comment…')}
        disabled={submitting}
        onSubmitShortcut={() => void handleSubmit()}
      />
      <div className="mt-2 flex justify-end">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              onClick={handleSubmit}
              disabled={!canSubmitComment || submitting || images.pending}
              aria-label={t('auto.components.GitHubItemDialog.0a73f59e85', 'Send comment')}
            >
              {submitting ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t('auto.components.GitHubItemDialog.0a73f59e85', 'Send comment')}
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
