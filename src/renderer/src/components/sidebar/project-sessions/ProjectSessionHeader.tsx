import { useRef, useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { launchProjectSession } from './launch-project-session'
import type { ProjectSessionGroup } from './project-session-groups'

export function ProjectSessionHeader({
  group,
  collapsed,
  onToggle,
  onOpenSession
}: {
  group: ProjectSessionGroup
  collapsed: boolean
  onToggle: () => void
  onOpenSession?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [pending, setPending] = useState(false)
  const header = useRef<HTMLDivElement>(null)
  const label = t(
    'components.native-chat.slashCommandDescriptions.newSession',
    'Start a new session'
  )
  const create = (): void => {
    const target = group.target
    if (!target || pending) {
      return
    }
    setPending(true)
    void launchProjectSession(target, () => header.current !== null)
      .then((opened) => {
        if (opened) {
          if (collapsed) {
            onToggle()
          }
          onOpenSession?.()
        }
      })
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : String(error))
      )
      .finally(() => setPending(false))
  }
  return (
    <div
      ref={header}
      role="group"
      aria-label={group.label}
      className="flex h-8 min-w-0 items-center gap-1 pb-1"
    >
      <Button
        type="button"
        variant="ghost-inset"
        size="toolbar"
        className="min-w-0 flex-1 justify-start"
        aria-expanded={!collapsed}
        title={group.path}
        onClick={onToggle}
      >
        <ChevronRight
          aria-hidden="true"
          className={cn('size-3.5 shrink-0 text-muted-foreground', !collapsed && 'rotate-90')}
        />
        <span className="truncate font-semibold">{group.label}</span>
      </Button>
      {group.target ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost-muted"
              aria-label={label}
              disabled={pending}
              onClick={create}
            >
              <Plus aria-hidden="true" className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {label}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  )
}
