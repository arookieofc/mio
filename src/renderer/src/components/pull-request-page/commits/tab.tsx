import { useId, type JSX, type MouseEvent } from 'react'
import { ExternalLink, GitCommitHorizontal, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { cn } from '@/lib/class-names'
import type { GitHubPRCommit } from '../../../../../shared/github/work-items/work-item-types'

type PRCommitsTabProps = {
  commits: readonly GitHubPRCommit[] | null | undefined
  commitCount: number | null | undefined
  prUrl: string
  loading: boolean
  onRetry: () => void
  onSelectCommit?: (oid: string) => void
}

const COMMIT_DATE_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
const COMMIT_ROW_CLASS = 'flex min-h-12 min-w-0 items-center justify-between gap-3 px-3 py-2'

function parseHttpUrl(rawUrl: string): URL | null {
  try {
    const url = new URL(rawUrl)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null
  } catch {
    return null
  }
}

function getHostedCommitsUrl(prUrl: string): string | null {
  const url = parseHttpUrl(prUrl)
  if (!url) {
    return null
  }
  const pathname = url.pathname.replace(/\/+$/, '')
  if (!/\/pull\/\d+$/.test(pathname)) {
    return null
  }
  url.pathname = `${pathname}/commits`
  url.search = ''
  url.hash = ''
  return url.href
}

function groupCommitsByDay(commits: readonly GitHubPRCommit[]) {
  const datedCommits = commits.map((commit) => {
    const timestamp = Date.parse(commit.authoredAt)
    return { commit, timestamp: Number.isNaN(timestamp) ? Infinity : timestamp }
  })
  datedCommits.sort((a, b) => a.timestamp - b.timestamp)

  const groups = new Map<string | undefined, { date: Date | null; commits: GitHubPRCommit[] }>()
  for (const { commit, timestamp } of datedCommits) {
    const date = Number.isFinite(timestamp) ? new Date(timestamp) : null
    const day = date?.toDateString()
    const group = groups.get(day)
    if (group) {
      group.commits.push(commit)
    } else {
      groups.set(day, { date, commits: [commit] })
    }
  }
  return groups
}

function CommitRow({
  commit,
  onSelectCommit
}: { commit: GitHubPRCommit } & Pick<PRCommitsTabProps, 'onSelectCommit'>): JSX.Element {
  const t = useTranslate()
  const id = useId()
  const href = parseHttpUrl(commit.url)?.href
  function selectNativeCommit(event: MouseEvent): boolean {
    const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
    if (!onSelectCommit || event.button !== 0 || modified) {
      return false
    }
    event.preventDefault()
    onSelectCommit(commit.oid)
    return true
  }

  const interactiveRowClass = cn(
    COMMIT_ROW_CLASS,
    'group/commit hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none'
  )
  const content = (
    <>
      <span className="min-w-0">
        <span
          id={`${id}-headline`}
          className="block wrap-anywhere text-sm font-medium underline-offset-4 group-hover/commit:underline group-focus-visible/commit:underline"
        >
          {commit.headline || t('pullRequestCommits.noMessage', 'No commit message')}
        </span>
        <span
          id={`${id}-author`}
          className="mt-0.5 block wrap-anywhere text-xs text-muted-foreground"
        >
          {commit.author || t('pullRequestCommits.unknownAuthor', 'Unknown author')}
        </span>
      </span>
      <code
        id={`${id}-oid`}
        className="shrink-0 rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground"
      >
        {commit.oid.slice(0, 7)}
      </code>
    </>
  )

  return (
    <li>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-labelledby={`${id}-headline ${id}-oid`}
          aria-describedby={`${id}-author`}
          onClick={(event) => {
            if (!selectNativeCommit(event)) {
              openAppHttpLinkFromAnchor(event)
            }
          }}
          className={interactiveRowClass}
        >
          {content}
        </a>
      ) : onSelectCommit ? (
        <button
          type="button"
          aria-labelledby={`${id}-headline ${id}-oid`}
          aria-describedby={`${id}-author`}
          className={cn(interactiveRowClass, 'w-full text-start')}
          onClick={selectNativeCommit}
        >
          {content}
        </button>
      ) : (
        <div className={COMMIT_ROW_CLASS}>{content}</div>
      )}
    </li>
  )
}

export function PRCommitsTab({
  commits,
  commitCount,
  prUrl,
  loading,
  onRetry,
  onSelectCommit
}: PRCommitsTabProps): JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const availableCommits = commits ?? []
  const shownCount = availableCommits.length
  const total =
    commitCount != null && Number.isSafeInteger(commitCount) && commitCount >= 0
      ? commitCount
      : null
  const incomplete = total === null || shownCount < total

  if (shownCount === 0 && loading) {
    return (
      <p
        role="status"
        className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-muted-foreground motion-safe:animate-in motion-safe:fade-in-0 motion-safe:fill-mode-backwards motion-safe:delay-150"
      >
        <LoadingSpinner className="size-4" />
        {t('pullRequestCommits.loading', 'Loading commits…')}
      </p>
    )
  }

  if (shownCount === 0 && (total === 0 || (total === null && commits != null))) {
    return (
      <p className="px-4 py-10 text-center text-sm text-muted-foreground">
        {t('pullRequestCommits.empty', 'No commits in this pull request.')}
      </p>
    )
  }

  const hostedUrl = incomplete ? getHostedCommitsUrl(prUrl) : null
  const dateFormat = uiDateTimeFormat(COMMIT_DATE_FORMAT, intlLocale)
  const groups = groupCommitsByDay(availableCommits)

  return (
    <div className="space-y-5 px-4 py-5 sm:px-6" aria-busy={loading}>
      {incomplete && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
          <p className="text-sm text-muted-foreground">
            {shownCount === 0
              ? t('pullRequestCommits.unavailable', 'Commit history is unavailable.')
              : total === null
                ? t('pullRequestCommits.unknownCount', 'The total commit count is unavailable.')
                : t('pullRequestCommits.partial', 'Showing {{shown}} of {{total}} commits.', {
                    shown: shownCount,
                    total
                  })}
          </p>
          <div className="flex min-w-0 flex-wrap gap-2">
            {shownCount === 0 && (
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                <RefreshCw aria-hidden="true" className="size-3.5" />
                {t('pullRequestCommits.retry', 'Retry')}
              </Button>
            )}
            {hostedUrl && (
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-auto min-h-8 min-w-0 whitespace-normal"
              >
                <a
                  href={hostedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={openAppHttpLinkFromAnchor}
                >
                  {t('pullRequestCommits.viewAll', 'View all commits on GitHub')}
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              </Button>
            )}
          </div>
        </div>
      )}
      {groups.size > 0 && (
        <div className="relative space-y-5 before:absolute before:inset-y-2 before:start-2 before:border-s before:border-border">
          {Array.from(groups, ([day, group]) => (
            <div key={day ?? 'unknown'} className="relative ps-7">
              <h2 className="mb-2 flex items-center text-xs font-medium text-muted-foreground">
                <GitCommitHorizontal
                  aria-hidden="true"
                  className="absolute start-0 size-4 bg-background"
                />
                {group.date ? (
                  <time dateTime={group.date.toISOString()}>{dateFormat.format(group.date)}</time>
                ) : (
                  t('pullRequestCommits.unknownDate', 'Unknown date')
                )}
              </h2>
              <ol
                role="list"
                className="overflow-hidden divide-y divide-border rounded-md border border-border"
              >
                {group.commits.map((commit) => (
                  <CommitRow key={commit.oid} commit={commit} onSelectCommit={onSelectCommit} />
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
