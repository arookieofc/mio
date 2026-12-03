import { Search } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { useAppStore } from '@/store'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { RailItem } from '@/components/app-rail/AppRailButton'
import { Button } from '@/components/ui/button'
import { activityItemTooltip } from './activity-bar-item-names'
import type { ActivityBarItem } from './activity-bar-buttons'
import type { RightSidebarTabRouting } from './use-right-sidebar-tab-routing'

const primaryTabs = ['explorer', 'source-control', 'debug'] as const

export function isCodeSidebarTab(id: ActivityBarItem['id']): boolean {
  return primaryTabs.some((tab) => tab === id)
}

export function CodeSidebarRail({
  items,
  effectiveTab,
  onSelect,
  sideActivities
}: {
  items: ActivityBarItem[]
  effectiveTab: ActivityBarItem['id'] | null
  onSelect: RightSidebarTabRouting['selectActivityTab']
  sideActivities: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const view = useAppStore((s) => s.rightSidebarExplorerView)
  const search = useAppStore((s) => s.showRightSidebarSearch)
  const searchShortcut = useOptionalShortcutLabel('sidebar.search.toggle')
  const searchLabel = t('auto.components.right.sidebar.SearchHeader.693cbeadd0', 'Search')
  const views = primaryTabs.flatMap((id) => {
    const item = items.find((candidate) => candidate.id === id)
    if (!item) {
      return []
    }
    const tabButton = {
      id,
      icon: item.icon,
      label: item.title,
      tooltip: activityItemTooltip(item),
      active: effectiveTab === id && (id !== 'explorer' || view === 'files'),
      select: (fromKeyboard: boolean) => onSelect(id, fromKeyboard)
    }
    const searchButton = {
      id: 'search',
      icon: Search,
      label: searchLabel,
      tooltip: searchShortcut ? `${searchLabel} (${searchShortcut})` : searchLabel,
      active: effectiveTab === 'explorer' && view === 'search',
      select: () => search()
    }
    return [...(sideActivities ? [] : [tabButton]), ...(id === 'explorer' ? [searchButton] : [])]
  })
  return (
    <div className="flex flex-col items-center gap-1 border-b border-worktree-sidebar-border py-1">
      {sideActivities}
      {views.map(({ id, icon: Icon, label, tooltip, active, select }) => (
        <RailItem key={id} tooltip={tooltip}>
          <Button
            type="button"
            variant={active ? 'secondary' : 'ghost-muted'}
            size="icon-sm"
            aria-label={label}
            aria-pressed={active}
            onClick={(event) => select(event.detail === 0)}
            {...keepPaneFocusPressProps}
          >
            <Icon size={16} />
          </Button>
        </RailItem>
      ))}
    </div>
  )
}
