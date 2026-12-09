import { useMemo, useState } from 'react'
import {
  Check,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  Clock,
  ExternalLink,
  Folder,
  Inbox
} from 'lucide-react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { cn } from '@/lib/class-names'
import type { Translate } from '@/i18n/use-translate'
import { DashboardHostBadge, dashboardHostTooltipLabel } from '../board/DashboardHostBadge'
import {
  countAttentionInboxStatuses,
  filterAttentionInboxItems,
  type AttentionInboxFilter,
  type AttentionInboxItem,
  type AttentionStatus
} from './attention-inbox-projection'

const FILTERS: readonly AttentionInboxFilter[] = ['all', 'needs-you', 'working', 'failed', 'done']

export function attentionStatusLabel(status: AttentionStatus, t: Translate): string {
  switch (status) {
    case 'needs-you':
      return t('dashboardInbox.status.needsYou', 'Needs you')
    case 'working':
      return t('dashboardInbox.status.working', 'Working')
    case 'failed':
      return t('dashboardInbox.status.failed', 'Failed')
    case 'done':
      return t('dashboardInbox.status.done', 'Done')
  }
}

function statusIcon(status: AttentionStatus): React.JSX.Element {
  switch (status) {
    case 'needs-you':
      return <CircleAlert className="size-3.5 text-agent-question" aria-hidden />
    case 'working':
      return <Clock className="size-3.5 text-agent-working" aria-hidden />
    case 'failed':
      return <CircleAlert className="size-3.5 text-destructive" aria-hidden />
    case 'done':
      return <Check className="size-3.5 text-muted-foreground" aria-hidden />
  }
}

function ItemRow({
  item,
  now,
  onOpen,
  onMarkRead
}: {
  item: AttentionInboxItem
  now: number
  onOpen: (item: AttentionInboxItem) => void
  onMarkRead: (item: AttentionInboxItem) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const hostLabel = dashboardHostTooltipLabel(item, t)
  const details: string[] = []
  if (item.askSummary) {
    details.push(item.askSummary)
  }
  if (item.preview && item.preview !== item.askSummary) {
    details.push(item.preview)
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div
        className={cn(
          'rounded-md transition-colors motion-reduce:transition-none',
          open && 'bg-muted/30'
        )}
      >
        <div className="flex items-start">
          <CollapsibleTrigger
            variant="row"
            className="min-h-11 min-w-0 flex-1 items-start text-left"
          >
            <ChevronRight
              className={cn(
                'mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                open && 'rotate-90'
              )}
              aria-hidden
            />
            <span className="mt-0.5 inline-flex shrink-0">{statusIcon(item.status)}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className={cn(
                    'truncate text-sm',
                    item.unseen ? 'font-semibold text-foreground' : 'font-medium text-foreground'
                  )}
                >
                  {item.title}
                </span>
                {item.unseen ? (
                  <>
                    <span className="size-1.5 shrink-0 rounded-full bg-foreground" aria-hidden />
                    <span className="sr-only">{t('dashboardInbox.unread', 'Unread')}</span>
                  </>
                ) : null}
              </span>
              <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-3xs text-muted-foreground">
                <span className="inline-flex shrink-0 items-center gap-1">
                  <AgentTypeIcon agentType={item.agentType} size={11} />
                  <span className="text-3xs">{attentionStatusLabel(item.status, t)}</span>
                </span>
                <span className="truncate">{item.repoName}</span>
                <span aria-hidden>·</span>
                <span className="truncate">{item.worktreeName}</span>
                {item.workspaceKind === 'folder' ? (
                  <Badge variant="referenceLabel">
                    <Folder className="size-2.5" aria-hidden />
                    {t('dashboardInbox.badge.folder', 'Folder')}
                  </Badge>
                ) : null}
                {item.hostKind === 'ssh' ||
                item.hostKind === 'remote' ||
                item.hostKind === 'wsl' ? (
                  <span className="inline-flex items-center gap-1">
                    <DashboardHostBadge
                      hostKind={item.hostKind}
                      executionHostId={item.executionHostId}
                      hostLabel={item.hostLabel}
                    />
                    {hostLabel ? <span className="truncate">{hostLabel}</span> : null}
                  </span>
                ) : null}
              </span>
            </span>
          </CollapsibleTrigger>
          <div className="flex shrink-0 items-center gap-1 py-2 pr-2">
            <span className="text-3xs whitespace-nowrap tabular-nums text-muted-foreground">
              {formatUiRelativeTime(item.timestamp - now)}
            </span>
            <Button
              variant="ghost-muted"
              size="xs-compact"
              onClick={() => onOpen(item)}
              aria-label={t('dashboardInbox.actions.openLabel', 'Open {{title}}', {
                title: item.title
              })}
            >
              <ExternalLink className="size-3" aria-hidden />
            </Button>
          </div>
        </div>
        <CollapsibleContent animation="height">
          <div className="flex flex-col gap-2 border-t border-border/60 px-2.5 py-2 pl-[42px]">
            {details.length > 0 ? (
              <p className="line-clamp-4 text-xs leading-snug whitespace-pre-wrap text-muted-foreground">
                {details.join('\n')}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('dashboardInbox.details.empty', 'No message preview for this agent yet.')}
              </p>
            )}
            <p className="font-mono text-2xs text-muted-foreground">{item.paneKey}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="xs" onClick={() => onOpen(item)}>
                <ExternalLink className="size-3" aria-hidden />
                {t('dashboardInbox.actions.open', 'Open')}
              </Button>
              <Button
                variant="ghost-muted"
                size="xs"
                onClick={() => onMarkRead(item)}
                aria-label={t('dashboardInbox.actions.markReadLabel', 'Mark {{title}} read', {
                  title: item.title
                })}
              >
                <CheckCheck className="size-3" aria-hidden />
                {t('dashboardInbox.actions.markRead', 'Mark read')}
              </Button>
            </div>
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}

type DashboardAttentionInboxProps = {
  items: AttentionInboxItem[]
  now: number
  onOpen: (item: AttentionInboxItem) => void
  onMarkRead: (item: AttentionInboxItem) => void
  onMarkAllRead?: () => void
}

/** Read-only index over dashboard/activity items; every action routes back to its authoritative source. */
export function DashboardAttentionInbox({
  items,
  now,
  onOpen,
  onMarkRead,
  onMarkAllRead
}: DashboardAttentionInboxProps): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<AttentionInboxFilter>('all')
  const counts = useMemo(() => countAttentionInboxStatuses(items), [items])
  const visible = useMemo(
    () => filterAttentionInboxItems(items, query, filter),
    [items, query, filter]
  )
  const total = counts['needs-you'] + counts.working + counts.failed + counts.done

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b border-border px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[160px] flex-1">
            <Inbox
              className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('dashboardInbox.search.placeholder', 'Search inbox…')}
              aria-label={t('dashboardInbox.search.label', 'Search attention inbox')}
              density="compact"
              inset="leadingIcon"
            />
          </div>
          {onMarkAllRead ? (
            <Button variant="ghost-muted" size="xs" onClick={onMarkAllRead} disabled={total === 0}>
              <CheckCheck className="size-3" aria-hidden />
              {t('dashboardInbox.actions.markAllRead', 'Mark all read')}
            </Button>
          ) : null}
        </div>
        <div
          role="tablist"
          aria-label={t('dashboardInbox.filters.label', 'Filter inbox')}
          className="inline-flex flex-wrap items-center gap-0.5 self-start rounded-lg border border-border/50 bg-muted/60 p-0.5"
        >
          {FILTERS.map((key) => {
            const count = key === 'all' ? total : counts[key]
            const label =
              key === 'all' ? t('dashboardInbox.filters.all', 'All') : attentionStatusLabel(key, t)
            const selected = filter === key
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setFilter(key)}
                className={cn(
                  'inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  selected
                    ? 'bg-background font-medium text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {label}
                <span className="text-3xs tabular-nums text-muted-foreground">{count}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-2">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1 px-3 py-10 text-center">
            <Inbox className="size-5 text-muted-foreground" aria-hidden />
            <p className="text-xs text-muted-foreground">
              {items.length === 0
                ? t('dashboardInbox.empty.none', 'Nothing needs your attention.')
                : t('dashboardInbox.empty.filtered', 'No items match this filter.')}
            </p>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-[720px] flex-col divide-y divide-border/40">
            {visible.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                now={now}
                onOpen={onOpen}
                onMarkRead={onMarkRead}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
