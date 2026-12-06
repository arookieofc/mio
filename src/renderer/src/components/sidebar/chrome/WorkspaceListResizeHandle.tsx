import type React from 'react'
import { cn } from '@/lib/class-names'

export function WorkspaceListResizeHandle({
  side,
  drawerCoversSeam,
  isResizing,
  onResizeStart
}: {
  side: 'left' | 'right'
  drawerCoversSeam: boolean
  isResizing: boolean
  onResizeStart: React.MouseEventHandler<HTMLDivElement>
}): React.JSX.Element {
  return (
    <div
      data-sidebar-resize-handle=""
      className={cn(
        'group absolute top-0 z-20 h-full w-[9px] cursor-col-resize',
        side === 'right' ? '-left-[9px]' : '-right-[9px]',
        drawerCoversSeam && (side === 'right' ? '-left-1.5 w-3' : '-right-1.5 w-3'),
        isResizing && 'bg-ring/10'
      )}
      onMouseDown={onResizeStart}
    >
      <div
        className={cn(
          'pointer-events-none absolute top-0 h-full w-px transition-colors group-hover:bg-ring/50 group-active:bg-ring',
          drawerCoversSeam ? 'left-1/2' : side === 'right' ? 'right-0' : 'left-0',
          isResizing && 'bg-ring'
        )}
      />
    </div>
  )
}
