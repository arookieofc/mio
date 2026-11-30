import React, { useCallback, useState } from 'react'
import { Check, LoaderCircle, Pencil, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { runPullRequestTitleUpdate } from '@/components/github/github-pull-request-title-draft-mutations'
import { useMountedRef } from '@/hooks/useMountedRef'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import type { GitHubWorkItemProjectOrigin } from '@/components/github/github-work-item-identity'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'

async function runTitleUpdateWithFeedback(
  args: Parameters<typeof runPullRequestTitleUpdate>[0]
): Promise<boolean> {
  try {
    await runPullRequestTitleUpdate(args)
    return true
  } catch (err) {
    toast.error(
      err instanceof Error
        ? err.message
        : translate(
            'auto.components.PullRequestPage.updateTitleFailed',
            'Failed to update pull request title'
          )
    )
    return false
  }
}

export function PullRequestTitleEditor({
  itemId,
  number,
  title,
  canEdit,
  repoPath,
  repoId,
  sourceContext,
  projectOrigin,
  prRepo,
  onMutated
}: {
  itemId: string
  number: number
  title: string
  canEdit: boolean
  repoPath: string | null
  repoId: string | null
  sourceContext?: TaskSourceContext | null
  projectOrigin?: GitHubWorkItemProjectOrigin
  prRepo: GitHubOwnerRepo | null
  onMutated: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const mountedRef = useMountedRef()
  const patchWorkItem = useAppStore((s) => s.patchWorkItem)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)
  const [saving, setSaving] = useState(false)
  const trimmedDraft = draft.trim()

  const startEditing = useCallback(() => {
    setDraft(title)
    setEditing(true)
  }, [title])

  const cancelEditing = useCallback(() => {
    setEditing(false)
  }, [])

  const save = useCallback(async () => {
    if (saving) {
      return
    }
    if (trimmedDraft.length === 0) {
      toast.error(translate('auto.components.PullRequestPage.titleRequired', 'Title is required'))
      return
    }
    if (trimmedDraft === title) {
      setEditing(false)
      return
    }
    setSaving(true)
    const updated = await runTitleUpdateWithFeedback({
      repoPath,
      repoId,
      sourceContext,
      projectOrigin,
      number,
      prRepo,
      title: trimmedDraft
    })
    if (updated) {
      patchWorkItem(itemId, { title: trimmedDraft }, repoId ?? undefined, { sourceContext })
      onMutated()
      if (mountedRef.current) {
        setEditing(false)
      }
    }
    if (mountedRef.current) {
      setSaving(false)
    }
  }, [
    itemId,
    mountedRef,
    number,
    onMutated,
    patchWorkItem,
    prRepo,
    projectOrigin,
    repoId,
    repoPath,
    saving,
    sourceContext,
    title,
    trimmedDraft
  ])

  if (editing) {
    return (
      <span className="flex items-center gap-1.5">
        <Input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void save()
            } else if (event.key === 'Escape') {
              event.preventDefault()
              cancelEditing()
            }
          }}
          disabled={saving}
          aria-label={t('auto.components.PullRequestPage.editTitle', 'Edit title')}
          variant="name"
          className="flex-1"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => void save()}
          disabled={saving || trimmedDraft.length === 0}
          aria-label={t('auto.components.right.sidebar.ChecksPanel.2ab7fd4b6d', 'Save')}
        >
          {saving ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Check className="size-4 text-emerald-500" />
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={cancelEditing}
          disabled={saving}
          aria-label={t('auto.components.right.sidebar.ChecksPanel.058039787c', 'Cancel')}
        >
          <X className="size-4" />
        </Button>
      </span>
    )
  }

  return (
    <span className="inline">
      <span className="break-words">{title}</span>
      {canEdit ? (
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-sm"
          onClick={startEditing}
          aria-label={t('auto.components.PullRequestPage.editTitle', 'Edit title')}
          className="ml-1 align-middle"
        >
          <Pencil className="size-3.5" />
        </Button>
      ) : null}
    </span>
  )
}
