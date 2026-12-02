import { Check, ChevronDown, ExternalLink, GitCommitHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { formatUiRelativeTimeFromDate } from '@/i18n/relative-time-format'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import type { GitHubPRCommit } from '../../../../../shared/github/work-items/work-item-types'

function parseHttpUrl(rawUrl: string): URL | null {
  try {
    const url = new URL(rawUrl)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null
  } catch {
    return null
  }
}

function getPullRequestCommitsUrl(prUrl: string): URL | null {
  const url = parseHttpUrl(prUrl)
  const prPath = url?.pathname.replace(/\/+$/, '')
  if (!url || !prPath || !/\/pull\/\d+$/.test(prPath)) {
    return null
  }
  url.pathname = `${prPath}/commits`
  url.search = ''
  url.hash = ''
  return url
}

function getHostedCommitUrl(commitsUrl: URL, commit: GitHubPRCommit): string {
  const oid = encodeURIComponent(commit.oid)
  const returnedUrl = parseHttpUrl(commit.url)
  // Keep fork, repository and host aliases scoped to the addressed pull request.
  return returnedUrl?.origin === commitsUrl.origin &&
    returnedUrl.pathname.replace(/\/+$/, '') === `${commitsUrl.pathname}/${oid}`
    ? returnedUrl.href
    : `${commitsUrl.href}/${oid}`
}

export function PRCommitSelector({
  commits,
  commitCount,
  prUrl,
  selectedOid,
  onSelect
}: {
  commits?: readonly GitHubPRCommit[]
  commitCount?: number
  prUrl: string
  selectedOid?: string
  onSelect?: (oid: string | null) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const commitsUrl = getPullRequestCommitsUrl(prUrl)
  if (!onSelect && !commitsUrl) {
    return null
  }

  const count = commitCount ?? commits?.length
  const hasCommits = Boolean(commits?.length)
  const currentOid = onSelect ? selectedOid : undefined
  const selectedHeadline = commits?.find((commit) => commit.oid === currentOid)?.headline.trim()
  const selectedShortOid = currentOid?.slice(0, 7)
  const allCommits = t('auto.components.PullRequestPage.allCommits', 'All commits')
  const openOnGitHub = t('auto.components.PullRequestPage.8ecda455a0', 'Open on GitHub')
  const allCommitsContent = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{allCommits}</span>
        <span className="block text-xs text-muted-foreground">
          {t('auto.components.PullRequestPage.combinedDiffInOrca', 'Combined diff in Orca')}
        </span>
      </span>
      {count !== undefined && (
        <span className="text-xs text-muted-foreground tabular-nums">
          {t('auto.components.right.sidebar.SourceControl.scopeCommitCount', '{{count}} commits', {
            count,
            defaultValue_one: '{{count}} commit'
          })}
        </span>
      )}
    </>
  )
  const commitRows = commits?.map((commit) => {
    const shortOid = commit.oid.slice(0, 7)
    const headline = commit.headline.trim()
    const label = headline || shortOid
    const authoredAt = formatUiRelativeTimeFromDate(commit.authoredAt, '', intlLocale)
    const metadata = [commit.author, authoredAt].filter(Boolean).join(' · ')
    const content = (
      <>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{label}</span>
          {metadata && (
            <span className="block truncate text-xs text-muted-foreground">{metadata}</span>
          )}
        </span>
        {headline && <span className="font-mono text-2xs text-muted-foreground">{shortOid}</span>}
      </>
    )
    if (onSelect) {
      return (
        <DropdownMenuRadioItem
          key={commit.oid}
          value={commit.oid}
          indicator="check"
          data-current={currentOid === commit.oid || undefined}
          textValue={label}
        >
          {content}
        </DropdownMenuRadioItem>
      )
    }
    return (
      commitsUrl && (
        <DropdownMenuItem
          key={commit.oid}
          textValue={label}
          onSelect={() => openAppHttpLink(getHostedCommitUrl(commitsUrl, commit))}
        >
          <GitCommitHorizontal aria-hidden="true" className="size-3.5" />
          {content}
          <ExternalLink aria-hidden="true" className="size-3" />
          <span className="sr-only">{openOnGitHub}</span>
        </DropdownMenuItem>
      )
    )
  })

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="xs" className="max-w-full">
          <GitCommitHorizontal aria-hidden="true" />
          <span className="max-w-44 truncate">
            {selectedHeadline || selectedShortOid || allCommits}
          </span>
          {selectedHeadline && (
            <span className="font-mono text-2xs text-muted-foreground">{selectedShortOid}</span>
          )}
          <ChevronDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={8}
        className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] w-80 min-w-0 max-w-(--radix-dropdown-menu-content-available-width)"
      >
        {onSelect ? (
          <DropdownMenuRadioGroup
            aria-label={allCommits}
            value={currentOid ?? ''}
            onValueChange={(oid) => onSelect(oid || null)}
          >
            <DropdownMenuRadioItem
              value=""
              indicator="check"
              data-current={!currentOid || undefined}
              textValue={allCommits}
            >
              {allCommitsContent}
            </DropdownMenuRadioItem>
            {hasCommits && <DropdownMenuSeparator />}
            {commitRows}
          </DropdownMenuRadioGroup>
        ) : (
          <>
            <DropdownMenuItem aria-current="true" data-current="true" textValue={allCommits}>
              <Check aria-hidden="true" className="size-3.5" />
              {allCommitsContent}
            </DropdownMenuItem>
            {hasCommits && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{openOnGitHub}</DropdownMenuLabel>
                {commitRows}
              </>
            )}
          </>
        )}
        {commitsUrl && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => openAppHttpLink(commitsUrl.href)}>
              <ExternalLink aria-hidden="true" className="size-3.5" />
              {t('pullRequestCommits.viewAll', 'View all commits on GitHub')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
