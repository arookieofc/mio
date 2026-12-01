import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ExternalLink, RefreshCw, Search, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { useAppStore } from '@/store'
import { projectViewCacheKey } from '@/store/github/cache/cache-identity'
import { githubProjectHost } from '../../../../../shared/github/projects/project-identity'
import ProjectPicker from '../picker/ProjectPicker'
import { ProjectViewTabStrip } from './ProjectViewStates'
import type { ProjectViewTableState } from './useProjectViewTable'

export function ProjectViewToolbar({
  tableState
}: {
  tableState: ProjectViewTableState
}): React.JSX.Element {
  const t = useTranslate()
  const {
    activeProject,
    visibleTable,
    views,
    viewId,
    currentProjectViewKey,
    currentAppliedOverride,
    loading,
    doFetch,
    setAppliedQueryByView,
    switchView,
    sourceTarget
  } = tableState
  const { project, selectedView } = useProjectViewMetadata(tableState)
  const listedView = views.find((view) => view.id === viewId)
  const projectViews = selectedView && !listedView ? [...views, selectedView] : views
  const projectUrl = hostedProjectUrl(project?.url)
  const viewUrl = hostedViewUrl(projectUrl, selectedView?.number || listedView?.number)
  const fetchView = (override: string | undefined): void => {
    if (!activeProject || !viewId) {
      return
    }
    void doFetch(
      {
        owner: activeProject.owner,
        ownerType: activeProject.ownerType,
        projectNumber: activeProject.number,
        host: githubProjectHost(activeProject.host),
        viewId
      },
      true,
      override
    )
  }
  const applyOverride = (override: string | undefined): void => {
    if (!currentProjectViewKey || override === currentAppliedOverride) {
      return
    }
    setAppliedQueryByView((previous) => {
      const next = { ...previous }
      if (override === undefined) {
        delete next[currentProjectViewKey]
      } else {
        next[currentProjectViewKey] = override
      }
      return next
    })
    fetchView(override)
  }

  return (
    <header className="min-w-0 flex-none border-b border-border bg-background">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-3 py-3">
        <div className="min-w-0 max-w-full space-y-2">
          <ProjectPicker
            activeProject={activeProject}
            onSelect={(selection) => void doFetch(selection, true)}
            sourceTarget={sourceTarget}
          />
          {activeProject ? (
            <h2 className="wrap-anywhere text-xl leading-tight font-semibold">
              {project?.title.trim() ||
                t('projectViews.toolbar.projectNumber', 'Project #{{number}}', {
                  number: activeProject.number
                })}
            </h2>
          ) : null}
        </div>
        {projectUrl ? (
          <Button asChild variant="outline" size="sm">
            <a
              href={projectUrl.href}
              target="_blank"
              rel="noreferrer"
              onClick={openAppHttpLinkFromAnchor}
            >
              {t('projectViews.toolbar.openProject', 'Open project in GitHub')}
              <ExternalLink aria-hidden="true" />
            </a>
          </Button>
        ) : null}
      </div>
      {projectViews.length > 0 ? (
        <nav aria-label={t('projectViews.toolbar.savedViews', 'Project views')}>
          <ProjectViewTabStrip
            views={projectViews}
            activeViewId={viewId ?? null}
            onPick={(nextViewId) => void switchView(nextViewId)}
          />
        </nav>
      ) : null}
      {currentProjectViewKey ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2 bg-muted/20 px-3 py-2">
          <ProjectFilterInput
            key={currentProjectViewKey}
            savedFilter={selectedView?.filter}
            appliedOverride={currentAppliedOverride}
            onApply={applyOverride}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                aria-label={t('projectViews.toolbar.viewActions', 'View actions')}
              >
                {t('projectViews.toolbar.view', 'View')}
                <ChevronDown aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={loading}
                onSelect={() => fetchView(currentAppliedOverride)}
              >
                <RefreshCw aria-hidden="true" />
                {loading
                  ? t('auto.components.github.project.ProjectViewWrapper.a8fa0d2bf5', 'Refreshing')
                  : t('projectViews.toolbar.refreshView', 'Refresh view')}
              </DropdownMenuItem>
              {currentAppliedOverride !== undefined ? (
                <DropdownMenuItem onSelect={() => applyOverride(undefined)}>
                  <Undo2 aria-hidden="true" />
                  {t('projectViews.toolbar.resetFilter', 'Reset to saved filter')}
                </DropdownMenuItem>
              ) : null}
              {viewUrl ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <a
                      href={viewUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={openAppHttpLinkFromAnchor}
                    >
                      <ExternalLink aria-hidden="true" />
                      {t(
                        'auto.components.github.project.ProjectViewWrapper.fd15491034',
                        'Open view in GitHub'
                      )}
                    </a>
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          <span role="status" className="ml-auto text-xs tabular-nums text-muted-foreground">
            {visibleTable && !tableState.error
              ? t('projectViews.toolbar.visibleItems', '{{count}} items', {
                  count: visibleTable.totalCount,
                  defaultValue_one: '{{count}} item'
                })
              : null}
          </span>
        </div>
      ) : null}
    </header>
  )
}

function useProjectViewMetadata({
  activeProject,
  sourceScope,
  table,
  viewId
}: ProjectViewTableState) {
  const cache = useAppStore((state) => (table ? null : state.projectViewCache))
  return useMemo(() => {
    if (table) {
      return { project: table.project, selectedView: table.selectedView }
    }
    if (!activeProject || !cache) {
      return {}
    }
    // Keep the heading and filter metadata available while a new query fills the current cache key.
    const prefix = projectViewCacheKey(
      activeProject.ownerType,
      activeProject.owner,
      activeProject.number,
      '',
      undefined,
      sourceScope,
      activeProject.host
    )
    let projectEntry: (typeof cache)[string] | undefined
    let viewEntry: (typeof cache)[string] | undefined
    for (const [key, entry] of Object.entries(cache)) {
      if (!key.startsWith(prefix) || !entry.data) {
        continue
      }
      if (!projectEntry || entry.fetchedAt > projectEntry.fetchedAt) {
        projectEntry = entry
      }
      if (
        entry.data.selectedView.id === viewId &&
        (!viewEntry || entry.fetchedAt > viewEntry.fetchedAt)
      ) {
        viewEntry = entry
      }
    }
    return { project: projectEntry?.data?.project, selectedView: viewEntry?.data?.selectedView }
  }, [activeProject, cache, sourceScope, table, viewId])
}

function hostedProjectUrl(url: string | undefined): URL | null {
  const parsed = url ? URL.parse(url) : null
  return parsed &&
    (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
    !parsed.username &&
    !parsed.password
    ? parsed
    : null
}

function hostedViewUrl(projectUrl: URL | null, number: number | undefined): string | null {
  if (!projectUrl || !number || !Number.isSafeInteger(number) || number < 1) {
    return null
  }
  const url = new URL(projectUrl.href)
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/views/${number}`
  url.search = ''
  url.hash = ''
  return url.href
}

function ProjectFilterInput({
  savedFilter,
  appliedOverride,
  onApply
}: {
  savedFilter: string | undefined
  appliedOverride: string | undefined
  onApply: (nextOverride: string | undefined) => void
}): React.JSX.Element {
  const t = useTranslate()
  const applied = appliedOverride ?? savedFilter ?? ''
  const [draft, setDraft] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const value = draft ?? applied
  const clearLabel = t('projectViews.toolbar.clearFilter', 'Clear filter')
  const apply = (next: string): void => {
    setDraft(null)
    if (next !== applied) {
      onApply(next === savedFilter ? undefined : next)
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const modifierPressed = navigator.userAgent.includes('Mac') ? event.metaKey : event.ctrlKey
      if (!modifierPressed || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'f') {
        return
      }
      if (document.querySelector('[role="dialog"]')) {
        return
      }
      const input = inputRef.current
      if (!input) {
        return
      }
      const target = event.target
      if (
        target instanceof HTMLElement &&
        target !== input &&
        (target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      input.focus()
      input.select()
    }
    addAppKeyListener('keydown', onKeyDown)
    return () => removeAppKeyListener('keydown', onKeyDown)
  }, [])

  return (
    <div
      className="relative min-w-0 flex-1 basis-48"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          apply(value)
        }
      }}
    >
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        data-github-project-search-input
        aria-label={t('projectViews.toolbar.filterItems', 'Filter items in this view')}
        density="compact"
        surface="background"
        inset="leadingIcon"
        adornment={value ? 'trailing' : 'none'}
        value={value}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            apply(value)
          } else if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            setDraft(null)
          }
        }}
        placeholder={t('projectViews.toolbar.filterPlaceholder', 'Filter by keyword or field')}
        className="h-8"
      />
      {value ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={clearLabel}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                inputRef.current?.focus()
                apply('')
              }}
              className="absolute right-1 top-1/2 -translate-y-1/2"
            >
              <X aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {clearLabel}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  )
}
