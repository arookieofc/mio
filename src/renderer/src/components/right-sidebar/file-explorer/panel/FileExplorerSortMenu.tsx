import {
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import {
  dirEntryOrderUsesModifiedTime,
  normalizeDirEntryOrder
} from '../../../../../../shared/file-listing/file-name-sort'

type SortBy = 'name' | 'type' | 'modified'

export function FileExplorerSortMenu(): React.JSX.Element {
  const t = useTranslate()
  const order = useAppStore((state) => normalizeDirEntryOrder(state.settings?.fileExplorerOrder))
  const updateSettings = useAppStore((state) => state.updateSettings)
  const by = dirEntryOrderUsesModifiedTime(order)
    ? 'modified'
    : order.endsWith('type')
      ? 'type'
      : 'name'
  const foldersFirst = order.startsWith('folders-first-')
  const updateOrder = (nextBy: SortBy, nextFoldersFirst: boolean) => {
    void updateSettings({
      fileExplorerOrder: nextFoldersFirst ? `folders-first-${nextBy}` : nextBy
    })
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{t('fileExplorerSort.label', 'Sort By')}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup
          value={by}
          onValueChange={(value) =>
            updateOrder(value === 'type' || value === 'modified' ? value : 'name', foldersFirst)
          }
        >
          <DropdownMenuRadioItem value="name">
            {t('fileExplorerSort.name', 'Name')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="type">
            {t('fileExplorerSort.type', 'Type')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="modified">
            {t('fileExplorerSort.modifiedTime', 'Modification Time')}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={foldersFirst}
          onCheckedChange={(checked) => updateOrder(by, checked)}
        >
          {t('fileExplorerSort.foldersFirst', 'Folders First')}
        </DropdownMenuCheckboxItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
