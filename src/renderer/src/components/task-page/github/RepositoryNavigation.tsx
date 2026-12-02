import { ChevronDown, ExternalLink, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import {
  openAppHttpLink,
  openAppHttpLinkFromAnchor
} from '@/lib/browser/navigation/app-http-link-open'
import { buildGitHubRepoUrl } from '../../../../../shared/github/repositories/links'
import { githubRepoIdentityKey } from '../../../../../shared/github/repositories/repository-identity-key'
import type { TaskPageComposerActionsModel } from '../use-task-page-composer-actions'

const GITHUB_ACTIONS_LABEL = 'GitHub Actions'

type RepositoryNavigationModel = Pick<
  TaskPageComposerActionsModel,
  | 'activeGithubTaskKind'
  | 'githubMode'
  | 'githubSourceDisplayState'
  | 'perRepoSourceState'
  | 'selectedGitHubRepoExternalLink'
>

function getResolvedRepositories({
  activeGithubTaskKind,
  githubMode,
  githubSourceDisplayState,
  perRepoSourceState
}: RepositoryNavigationModel) {
  const projectMode = githubMode === 'project'
  const sourceState = projectMode ? perRepoSourceState : githubSourceDisplayState
  const otherKind = activeGithubTaskKind === 'issues' ? 'prs' : 'issues'
  const repositories = new Map<string, { url: string; label: string; host: string }>()
  for (const { sources } of sourceState) {
    const source = sources?.[activeGithubTaskKind] ?? (projectMode ? sources?.[otherKind] : null)
    const host = source?.host?.trim()
    // Older sources can omit the host, which would make the URL builder default to github.com.
    if (!source || !host) {
      continue
    }
    const url = buildGitHubRepoUrl({ ...source, host })
    if (url) {
      repositories.set(githubRepoIdentityKey(source), {
        url,
        label: `${source.owner}/${source.repo}`,
        host
      })
    }
  }
  return [...repositories.values()]
}

export function TaskPageGitHubRepositoryNavigation({
  model
}: {
  model: RepositoryNavigationModel
}): React.JSX.Element | null {
  const t = useTranslate()
  const repositories = getResolvedRepositories(model)
  const repoLink = model.selectedGitHubRepoExternalLink
  const actionsLabel = (
    <>
      <Workflow aria-hidden className="size-3.5 @min-[40rem]/rail-page:hidden" />
      <span className="@max-[40rem]/rail-page:sr-only">{GITHUB_ACTIONS_LABEL}</span>
    </>
  )
  if (repoLink && repositories.some(({ url }) => url === repoLink.url)) {
    const openRepoLabel = t('auto.components.TaskPage.8d1e17a3ef', 'Open {{value0}} in GitHub', {
      value0: repoLink.label
    })
    return (
      <>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="ghost" size="icon-toolbar">
              <a
                href={repoLink.url}
                target="_blank"
                rel="noreferrer"
                onClick={openAppHttpLinkFromAnchor}
                aria-label={openRepoLabel}
              >
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {openRepoLabel}
          </TooltipContent>
        </Tooltip>
        <Button asChild variant="ghost" size="toolbar">
          <a
            href={`${repoLink.url}/actions`}
            target="_blank"
            rel="noreferrer"
            onClick={openAppHttpLinkFromAnchor}
          >
            {actionsLabel}
          </a>
        </Button>
      </>
    )
  }
  if (repositories.length === 0) {
    return null
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="toolbar">
          {actionsLabel}
          <ChevronDown aria-hidden className="size-3.5 @max-[40rem]/rail-page:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-72 max-w-(--radix-dropdown-menu-content-available-width)"
      >
        {repositories.map(({ url, label, host }) => {
          const entryName = `${label} ${host}`
          return (
            <DropdownMenuItem
              key={url}
              aria-label={entryName}
              textValue={entryName}
              onSelect={() => openAppHttpLink(`${url}/actions`)}
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="wrap-anywhere">{label}</span>
                <span className="text-xs text-muted-foreground wrap-anywhere">{host}</span>
              </span>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
