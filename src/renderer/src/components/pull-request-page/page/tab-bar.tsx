import { FileDiff, GitCommitHorizontal, ListChecks, MessagesSquare } from 'lucide-react'
import { TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'

export function PullRequestTabBar({
  commitCount,
  checkCount,
  fileCount,
  showCommits = true,
  showChecks = true,
  showFiles = true
}: {
  commitCount?: number
  checkCount?: number
  fileCount?: number
  showCommits?: boolean
  showChecks?: boolean
  showFiles?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const tabs = [
    {
      value: 'conversation',
      label: t('auto.components.PullRequestPage.9e8d45700e', 'Conversation'),
      icon: MessagesSquare
    },
    {
      value: 'commits',
      label: t('auto.components.PullRequestPage.commits', 'Commits'),
      icon: GitCommitHorizontal,
      count: commitCount,
      visible: showCommits
    },
    {
      value: 'checks',
      label: t('auto.components.PullRequestPage.94d95cf1f7', 'Checks'),
      icon: ListChecks,
      count: checkCount,
      visible: showChecks
    },
    {
      value: 'files',
      label: t('auto.components.PullRequestPage.4d18310d55', 'Files changed'),
      icon: FileDiff,
      count: fileCount,
      visible: showFiles
    }
  ]
  return (
    <div className="@container min-w-0 shrink-0 overflow-x-auto border-b border-border scrollbar-sleek">
      <TabsList
        variant="line"
        aria-label={t('auto.components.PullRequestPage.pullRequestTabs', 'Pull request navigation')}
        className="mx-1 justify-start @md:mx-4"
      >
        {tabs.map(({ value, label, icon: Icon, count, visible }) =>
          visible === false ? null : (
            <TabsTrigger
              key={value}
              value={value}
              className="shrink-0 grow-0 scroll-mx-1"
              onFocus={(event) =>
                event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              }
            >
              <Icon aria-hidden="true" className="hidden size-4 @md:block" />
              {label}
              {count !== undefined && (
                <span className="rounded-full bg-muted px-1.5 text-2xs tabular-nums text-foreground">
                  {count}
                </span>
              )}
            </TabsTrigger>
          )
        )}
      </TabsList>
    </div>
  )
}
