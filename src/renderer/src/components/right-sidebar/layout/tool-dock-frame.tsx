import type { ReactNode, RefObject } from 'react'
import { cn } from '@/lib/class-names'
import { RIGHT_SIDEBAR_SIDE_ACTIVITY_BAR_WIDTH } from './right-sidebar-width'

export function ToolDockFrame({
  dockRef,
  side,
  reserveHeader,
  open,
  overlay,
  children
}: {
  dockRef: RefObject<HTMLDivElement | null>
  side: 'left' | 'right'
  reserveHeader: boolean
  open: boolean
  overlay: boolean
  children: ReactNode
}) {
  if (side === 'left' && !open) {
    return <div ref={dockRef} data-tool-dock={side} hidden />
  }
  return (
    <div
      ref={dockRef}
      data-tool-dock={side}
      className={cn('relative shrink-0 flex min-h-0', reserveHeader && 'pt-(--app-header-height)')}
      style={overlay || !open ? { width: RIGHT_SIDEBAR_SIDE_ACTIVITY_BAR_WIDTH } : undefined}
    >
      <div
        className={cn(
          'flex min-h-0',
          side === 'left' && 'flex-row-reverse',
          overlay && open && 'absolute inset-y-0 z-20 shadow-lg',
          overlay && (side === 'left' ? 'left-0' : 'right-0'),
          overlay && reserveHeader && 'top-(--app-header-height)'
        )}
      >
        {children}
      </div>
    </div>
  )
}
