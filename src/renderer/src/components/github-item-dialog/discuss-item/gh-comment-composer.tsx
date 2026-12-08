import React, { useCallback, useState } from 'react'
import { LoaderCircle, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { GitHubMarkdownComposer } from '@/components/github/GitHubMarkdownComposer'
import { githubCommentImageUploadAddress } from '@/components/github/github-comment-image-upload-address'
import { useGitHubCommentSubmission } from '@/components/github/use-github-comment-submission'
import type { PRComment } from '../../../../../shared/github/comments/comment-types'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import { isDefaultGitHubHost } from '../../../../../shared/github/repositories/repository-identity-key'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import { useTranslate } from '@/i18n/use-translate'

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
  const [draftVersion, setDraftVersion] = useState(0)
  const onSubmitted = useCallback(() => setDraftVersion((version) => version + 1), [])
  const { body, setBody, submitting, images, handleSubmit, canSubmitComment } =
    useGitHubCommentSubmission({
      surface: 'issue-dialog',
      repoPath,
      repoId,
      sourceContext,
      issueNumber,
      itemType,
      prRepo,
      onCommentAdded,
      onSubmitted
    })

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
