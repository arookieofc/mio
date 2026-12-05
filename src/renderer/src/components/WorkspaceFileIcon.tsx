import { resolveWorkspaceFileIcon } from '@/lib/jetbrains-file-icons'
import { useActivePluginIconTheme } from '@/store/plugins/appearance/plugin-icon-themes'
import { PluginIcon } from './icons/FileTypeIcon'

export function WorkspaceFileIcon({
  path,
  directory = false,
  open = false
}: {
  path: string
  directory?: boolean
  open?: boolean
}): React.JSX.Element {
  const theme = useActivePluginIconTheme((s) => s.theme)
  const icon = resolveWorkspaceFileIcon(theme, path, directory, open)
  if (typeof icon === 'number') {
    return <PluginIcon index={icon} className="size-4 shrink-0 text-muted-foreground" />
  }
  return (
    <span aria-hidden="true" className="relative size-4 shrink-0" data-workspace-file-icon="">
      <img src={icon.light} alt="" className="block size-4 dark:hidden" draggable={false} />
      <img src={icon.dark} alt="" className="hidden size-4 dark:block" draggable={false} />
    </span>
  )
}
