import React, { useId, useMemo, useRef } from 'react'
import { Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type {
  GitHubProjectSettings,
  GitHubProjectSummary
} from '../../../../../shared/github/projects/project-types'
import type { GitHubProjectViewError } from '../../../../../shared/github/projects/project-result-types'
import { isGitHubProjectRefInputTooLarge } from '../../../../../shared/github/projects/project-ref-input'
import {
  githubProjectHost,
  githubProjectIdentityKey,
  type GitHubProjectIdentity
} from '../../../../../shared/github/projects/project-identity'
import { isGitHubProjectPickerQueryTooLarge } from './github-project-picker-filter'
import type { ProjectPickerChoice } from './project-picker-selection'
import {
  ProjectPickerError,
  ProjectPickerPartialFailures,
  ProjectPickerRow,
  ProjectPickerSection,
  ProjectPickerStatus
} from './ProjectPickerPanels'

type Props = {
  query: string
  onQueryChange: (query: string) => void
  browseHost: string | undefined
  browseError: GitHubProjectViewError | null
  browseLoading: boolean
  browseProjects: GitHubProjectSummary[]
  filteredBrowse: GitHubProjectSummary[]
  partialFailures: { owner: string; message: string }[]
  projectSettings: GitHubProjectSettings
  onChooseProject: (choice: ProjectPickerChoice) => void | Promise<void>
  onUpdateSettings: (
    mutate: (previous: GitHubProjectSettings) => GitHubProjectSettings
  ) => void | Promise<void>
  pasteInput: string
  pasteError: string | null
  pasteBusy: boolean
  canSubmitPasteInput: boolean
  onPasteInputChange: (input: string, error: string | null) => void
  onPaste: () => void | Promise<void>
}

export function ProjectPickerBrowse(props: Props): React.JSX.Element {
  const t = useTranslate()
  const searchRef = useRef<HTMLInputElement>(null)
  const searchLabel = t(
    'auto.components.github.project.ProjectPicker.f492e1b539',
    'Search projects'
  )
  const clearLabel = t(
    'auto.components.github.project.ProjectViewWrapper.7245c3d7ac',
    'Clear search'
  )
  return (
    <div className="flex max-h-(--radix-popover-content-available-height) flex-col">
      <div className="shrink-0 border-b border-border px-3 py-2">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={searchRef}
            autoFocus
            value={props.query}
            onChange={(event) => props.onQueryChange(event.target.value)}
            aria-label={searchLabel}
            placeholder={searchLabel}
            inset="leadingIcon"
            adornment="trailing"
            className="h-8"
          />
          {props.query ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="muted-field-icon"
                  size="icon-xs"
                  aria-label={clearLabel}
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                  onClick={() => {
                    props.onQueryChange('')
                    searchRef.current?.focus()
                  }}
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
      </div>
      <div className="max-h-[340px] min-h-0 overflow-y-auto scrollbar-sleek">
        {props.browseError ? (
          <ProjectPickerError
            error={props.browseError}
            host={props.browseHost ?? props.browseError.host}
          />
        ) : props.partialFailures.length > 0 ? (
          <ProjectPickerPartialFailures failures={props.partialFailures} />
        ) : null}
        <ProjectBrowseRows {...props} />
      </div>
      <ProjectPasteInput {...props} />
    </div>
  )
}

function ProjectBrowseRows(props: Props): React.JSX.Element {
  const t = useTranslate()
  const { projectSettings } = props
  const discoveredByKey = useMemo(
    () =>
      new Map(props.browseProjects.map((project) => [githubProjectIdentityKey(project), project])),
    [props.browseProjects]
  )
  const queryTooLarge = isGitHubProjectPickerQueryTooLarge(props.query)
  const query = queryTooLarge ? '' : props.query.trim().toLowerCase()
  const searching = queryTooLarge || query.length > 0
  const matchesSearch = (project: GitHubProjectIdentity): boolean => {
    if (queryTooLarge) {
      return false
    }
    if (!query) {
      return true
    }
    const title = discoveredByKey.get(githubProjectIdentityKey(project))?.title
    return (
      project.owner.toLowerCase().includes(query) ||
      String(project.number).includes(query) ||
      (title?.toLowerCase().includes(query) ?? false)
    )
  }
  const pinnedKeys = new Set(projectSettings.pinned.map(githubProjectIdentityKey))
  const savedSections = [
    {
      id: 'pinned',
      label: t('auto.components.github.project.ProjectPicker.707843206c', 'Pinned'),
      projects: projectSettings.pinned.filter(matchesSearch)
    },
    {
      id: 'recent',
      label: t('auto.components.github.project.ProjectPicker.b3044b7a25', 'Recent'),
      projects: projectSettings.recent.filter(
        (project) => !pinnedKeys.has(githubProjectIdentityKey(project)) && matchesSearch(project)
      )
    }
  ]
  const showEmpty =
    !props.browseLoading &&
    !props.browseError &&
    (props.partialFailures.length === 0 || searching) &&
    props.filteredBrowse.length === 0 &&
    savedSections.every(({ projects }) => projects.length === 0)

  return (
    <>
      {savedSections.map(({ id, label, projects }) =>
        projects.length > 0 ? (
          <ProjectPickerSection key={id} label={label}>
            {projects.map((project) => {
              const key = githubProjectIdentityKey(project)
              return (
                <SavedProjectRow
                  key={key}
                  project={project}
                  title={discoveredByKey.get(key)?.title}
                  pinned={id === 'pinned'}
                  hasView={projectSettings.lastViewByProject[key]?.viewId != null}
                  onChooseProject={props.onChooseProject}
                  onUpdateSettings={props.onUpdateSettings}
                />
              )
            })}
          </ProjectPickerSection>
        ) : null
      )}
      {props.browseLoading || showEmpty || props.filteredBrowse.length > 0 ? (
        <ProjectPickerSection
          label={t('auto.components.github.project.ProjectPicker.b787682111', 'Browse all')}
        >
          {props.browseLoading ? (
            <ProjectPickerStatus loading>
              {t('projectViews.picker.loadingProjects', 'Loading projects…')}
            </ProjectPickerStatus>
          ) : showEmpty ? (
            <ProjectPickerStatus>
              {searching
                ? t('projectViews.picker.noMatches', 'No projects match your search.')
                : t('projectViews.picker.noProjects', 'No projects found.')}
            </ProjectPickerStatus>
          ) : null}
          {props.filteredBrowse.map((project) => (
            <ProjectPickerRow
              key={githubProjectIdentityKey(project)}
              project={project}
              title={project.title}
              onClick={() =>
                props.onChooseProject({
                  owner: project.owner,
                  ownerType: project.ownerType,
                  number: project.number,
                  host: githubProjectHost(project.host),
                  title: project.title
                })
              }
            />
          ))}
        </ProjectPickerSection>
      ) : null}
    </>
  )
}

function SavedProjectRow({
  project,
  title,
  pinned,
  hasView,
  onChooseProject,
  onUpdateSettings
}: Pick<Props, 'onChooseProject' | 'onUpdateSettings'> & {
  project: GitHubProjectIdentity
  title?: string
  pinned: boolean
  hasView: boolean
}): React.JSX.Element {
  const { owner, ownerType, number } = project
  const identity = { owner, ownerType, number, host: githubProjectHost(project.host) }
  const pin = (): void => {
    void onUpdateSettings((previous) => ({
      ...previous,
      pinned: [...previous.pinned, identity].slice(0, 20)
    }))
  }
  const removePin = (): void => {
    const key = githubProjectIdentityKey(project)
    void onUpdateSettings((previous) => ({
      ...previous,
      pinned: previous.pinned.filter((candidate) => githubProjectIdentityKey(candidate) !== key)
    }))
  }
  return (
    <ProjectPickerRow
      project={identity}
      title={title}
      onClick={() => onChooseProject({ ...identity, title })}
      onPin={!pinned && hasView ? pin : undefined}
      onRemovePin={pinned && !hasView ? removePin : undefined}
    />
  )
}

function ProjectPasteInput(props: Props): React.JSX.Element {
  const t = useTranslate()
  const errorId = useId()
  const pasteLabel = t(
    'auto.components.github.project.ProjectPicker.5113ecc298',
    'Add by URL or owner/number'
  )
  return (
    <div className="shrink-0 border-t border-border px-3 py-2">
      <div className="flex gap-2">
        <Input
          value={props.pasteInput}
          onChange={(event) => {
            const input = event.target.value
            props.onPasteInputChange(
              input,
              isGitHubProjectRefInputTooLarge(input)
                ? t(
                    'projectViews.error.inputTooLarge',
                    'Project reference is too large to resolve.'
                  )
                : null
            )
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && !props.pasteBusy) {
              event.preventDefault()
              void props.onPaste()
            }
          }}
          aria-label={pasteLabel}
          aria-invalid={props.pasteError ? true : undefined}
          aria-describedby={props.pasteError ? errorId : undefined}
          placeholder={pasteLabel}
          className="h-8"
        />
        <Button
          type="button"
          size="sm"
          onClick={() => void props.onPaste()}
          disabled={!props.canSubmitPasteInput}
        >
          {t('auto.components.github.project.ProjectPicker.fce99a24a7', 'Add')}
        </Button>
      </div>
      {props.pasteError ? (
        <div id={errorId} role="alert" className="mt-1 text-xs text-destructive">
          {props.pasteError}
        </div>
      ) : null}
    </div>
  )
}
