import React, { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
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
  onMutated,
  children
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
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const mountedRef = useMountedRef()
  const patchWorkItem = useAppStore((s) => s.patchWorkItem)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)
  const [saving, setSaving] = useState(false)
  const editorRef = useRef<HTMLDivElement>(null)
  const restoreEditFocus = useRef(false)
  const trimmedDraft = draft.trim()

  const startEditing = useCallback(() => {
    setDraft(title)
    setEditing(true)
  }, [title])

  const finishEditing = useCallback(() => {
    const focusedElement = document.activeElement
    restoreEditFocus.current =
      canEdit &&
      (focusedElement === document.body || Boolean(editorRef.current?.contains(focusedElement)))
    setEditing(false)
  }, [canEdit])

  const setEditButtonRef = useCallback((button: HTMLButtonElement | null) => {
    if (button && restoreEditFocus.current) {
      restoreEditFocus.current = false
      button.focus({ preventScroll: true })
    }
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
      finishEditing()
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
        finishEditing()
      }
    }
    if (mountedRef.current) {
      setSaving(false)
    }
  }, [
    finishEditing,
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

  return (
    <div className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-2">
      <h1
        className={
          editing
            ? 'sr-only'
            : 'min-w-0 flex-[1_1_16rem] wrap-anywhere text-2xl leading-tight font-semibold text-foreground @2xl/pr-header:text-3xl'
        }
      >
        {title}{' '}
        <span className="font-normal whitespace-nowrap text-muted-foreground">#{number}</span>
      </h1>
      {editing ? (
        <div
          ref={editorRef}
          className="flex min-w-0 flex-[1_1_24rem] flex-wrap items-center gap-1.5"
          aria-busy={saving}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !saving) {
              event.preventDefault()
              event.stopPropagation()
              finishEditing()
            }
          }}
        >
          <Input
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void save()
              }
            }}
            disabled={saving}
            aria-label={t('auto.components.PullRequestPage.editTitle', 'Edit title')}
            variant="name"
            className="flex-[1_1_12rem]"
          />
          <div className="flex max-w-full flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="toolbar"
              onClick={() => void save()}
              disabled={saving || trimmedDraft.length === 0}
            >
              {t('auto.components.right.sidebar.ChecksPanel.2ab7fd4b6d', 'Save')}
              {saving ? <LoadingSpinner className="size-3.5" /> : null}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="toolbar"
              onClick={finishEditing}
              disabled={saving}
            >
              {t('auto.components.right.sidebar.ChecksPanel.058039787c', 'Cancel')}
            </Button>
          </div>
        </div>
      ) : null}
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1 pt-0.5 @2xl/pr-header:pt-1">
        {!editing && canEdit ? (
          <Button
            ref={setEditButtonRef}
            type="button"
            variant="outline"
            size="toolbar"
            onClick={startEditing}
            aria-label={t('auto.components.PullRequestPage.editTitle', 'Edit title')}
          >
            {t('menu.edit', 'Edit')}
          </Button>
        ) : null}
        {children}
      </div>
    </div>
  )
}
