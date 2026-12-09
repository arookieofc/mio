import { Fragment, useState } from 'react'
import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { GripVertical } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Button } from '../../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '../../ui/dropdown-menu'
import { getManagedAccountPrimaryLabel } from '../../../../../shared/agent-accounts/managed-account-display-names'

type SavedAccount = { id: string; email: string; displayName?: string | null }

export function SortableAccountRows<T extends SavedAccount>({
  accounts,
  renderAccount,
  onMove,
  disabled
}: {
  accounts: readonly T[]
  renderAccount: (account: T) => React.ReactNode
  onMove?: (ids: string[]) => void
  disabled: boolean
}): React.JSX.Element {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [ids, setIds] = useState(() => accounts.map(({ id }) => id))
  if (ids.length !== accounts.length || accounts.some(({ id }, index) => id !== ids[index])) {
    setIds(accounts.map(({ id }) => id))
  }
  const move = (from: number, to: number): void => {
    if (!disabled && from >= 0 && to >= 0 && from !== to && to < ids.length) {
      onMove?.(arrayMove(ids, from, to))
    }
  }
  if (!onMove || accounts.length < 2) {
    return (
      <>
        {accounts.map((account) => (
          <Fragment key={account.id}>{renderAccount(account)}</Fragment>
        ))}
      </>
    )
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over) {
          move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
        }
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {accounts.map((account, index) => (
          <SortableAccountRow
            key={account.id}
            account={account}
            disabled={disabled}
            moveUp={index > 0 ? () => move(index, index - 1) : undefined}
            moveDown={index < ids.length - 1 ? () => move(index, index + 1) : undefined}
          >
            {renderAccount(account)}
          </SortableAccountRow>
        ))}
      </SortableContext>
    </DndContext>
  )
}

function SortableAccountRow({
  account,
  disabled,
  moveUp,
  moveDown,
  children
}: {
  account: SavedAccount
  disabled: boolean
  moveUp?: () => void
  moveDown?: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const [menuOpen, setMenuOpen] = useState(false)
  const { setNodeRef, setActivatorNodeRef, listeners, transform, transition, isDragging } =
    useSortable({ id: account.id, disabled })
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition
      }}
      className={cn('relative flex items-center gap-1', isDragging && 'z-10 opacity-80')}
    >
      <DropdownMenu open={menuOpen} onOpenChange={(open) => setMenuOpen(open && !disabled)}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={setActivatorNodeRef}
            type="button"
            variant="ghost-muted"
            size="icon-xs"
            className="shrink-0 touch-none cursor-grab active:cursor-grabbing"
            disabled={disabled}
            aria-label={t('accounts.order.handle', 'Reorder {{account}}', {
              account: getManagedAccountPrimaryLabel(account)
            })}
            onPointerDown={(event) => {
              listeners?.onPointerDown?.(event)
              event.preventDefault()
            }}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <GripVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem disabled={!moveUp || disabled} onSelect={moveUp}>
            {t('accounts.order.moveUp', 'Move up')}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!moveDown || disabled} onSelect={moveDown}>
            {t('accounts.order.moveDown', 'Move down')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
