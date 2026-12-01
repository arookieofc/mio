import { ExternalLink } from 'lucide-react'
import { ContextMenuItem } from '@/components/ui/context-menu'
import type { BrowserWorkspace } from '../../../../../shared/browser/workspaces/browser-workspace-types'
import { getLiveBrowserUrl } from '../../browser-pane/describe-page/live-browser-url-registry'
import { getOpenableExternalUrl } from '../../browser-pane/describe-page/browser-page-url-display'
import { useTranslate } from '@/i18n/use-translate'

/** Mounted only while the tab menu is open; opens what the page's own menus open for its network. */
export function BrowserTabOpenExternallyItem({
  tab,
  onOpen
}: {
  tab: BrowserWorkspace
  onOpen: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const liveUrl = getLiveBrowserUrl(tab.id) ?? tab.url
  const externalUrl = getOpenableExternalUrl(liveUrl)
  return (
    <ContextMenuItem onSelect={() => externalUrl && onOpen(externalUrl)} disabled={!externalUrl}>
      <ExternalLink className="size-3.5" />
      {t('auto.components.tab.bar.BrowserTab.6e0bc8f3a8', 'Open In Browser')}
    </ContextMenuItem>
  )
}
