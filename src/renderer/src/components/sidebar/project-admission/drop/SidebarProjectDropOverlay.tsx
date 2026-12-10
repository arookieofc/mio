import { FolderPlus, Loader2 } from 'lucide-react'
import { cn } from '@/lib/class-names'
import type { SidebarProjectDropAffordance } from './sidebar-project-drop'

export function SidebarProjectDropOverlay({
  affordance
}: {
  affordance: SidebarProjectDropAffordance
}): React.JSX.Element | null {
  if (!affordance.visible) {
    return null
  }
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-1.5 rounded-md border bg-worktree-sidebar-accent/95 px-4 text-center text-worktree-sidebar-accent-foreground shadow-xs',
        affordance.tone === 'blocked' ? 'border-destructive/70' : 'border-worktree-sidebar-ring/70'
      )}
    >
      {affordance.tone === 'busy' ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : (
        <FolderPlus className="size-5 text-muted-foreground" />
      )}
      <div className="text-sm font-medium">{affordance.label}</div>
      <div className="text-xs text-muted-foreground">{affordance.description}</div>
    </div>
  )
}
