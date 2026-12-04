import { useEffect, useState } from 'react'
import { Crosshair, X } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useDebugSessionStore, type DebugSessionInfo } from '@/store/debug/use-debug-session-store'
import { currentDebugConnection } from '@/store/debug/debug-runtime-connection'
import type { DataBreakpointAccess } from '@/store/debug/debug-session-types'
import { TextTooltip } from '@/components/ui/tooltip'

function accessLabel(t: ReturnType<typeof useTranslate>, access: DataBreakpointAccess | null) {
  switch (access) {
    case 'write':
      return t('ideDataBreakpoints.write', 'Break on write')
    case 'read':
      return t('ideDataBreakpoints.read', 'Break on read')
    case 'readWrite':
      return t('ideDataBreakpoints.readWrite', 'Break on read or write')
    case null:
      return t('ideDataBreakpoints.defaultAccess', 'Break on access')
  }
}

type VariableProps = { container: number; name: string; label: string }
function DataBreakpointChoices({ container, name, label }: VariableProps) {
  const t = useTranslate()
  const inspect = useDebugSessionStore((s) => s.inspectDataBreakpoint)
  const [target, setTarget] = useState<Awaited<ReturnType<typeof inspect>>>()
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    void inspect(container, name, label)
      .then((value) => {
        if (current) {
          setTarget(value)
        }
      })
      .catch((err) => {
        if (current) {
          setError(err instanceof Error ? err.message : String(err))
        }
      })
    return () => {
      current = false
    }
  }, [container, name, label, inspect])
  if (error) {
    return (
      <DropdownMenuLabel role="alert" className="max-w-72 whitespace-normal">
        {error}
      </DropdownMenuLabel>
    )
  }
  if (!target || !target.accessTypes.length) {
    return (
      <DropdownMenuLabel role="status" className="max-w-72 whitespace-normal">
        {target
          ? target.description ||
            t('ideDataBreakpoints.unavailable', 'This variable cannot be monitored.')
          : t('ideDataBreakpoints.loading', 'Checking available access types…')}
      </DropdownMenuLabel>
    )
  }
  return (
    <>
      {target.accessTypes.map((access) => (
        <DropdownMenuItem key={access ?? 'default'} onSelect={() => void target.arm(access)}>
          {accessLabel(t, access)}
        </DropdownMenuItem>
      ))}
    </>
  )
}

export function VariableDataBreakpointMenu(props: VariableProps) {
  const t = useTranslate()
  const available = useDebugSessionStore(
    (s) =>
      s.status === 'stopped' && s.activeFrameId !== null && s.capabilities?.sessionDataBreakpoints
  )
  if (
    !available ||
    currentDebugConnection()?.supportsDataBreakpoints === false ||
    props.container <= 0
  ) {
    return null
  }
  const label = t('ideDataBreakpoints.set', 'Set data breakpoint on {{name}}', {
    name: props.label
  })
  return (
    <DropdownMenu>
      <TextTooltip text={label}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className="inline-flex rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Crosshair className="size-3" />
          </button>
        </DropdownMenuTrigger>
      </TextTooltip>
      <DropdownMenuContent align="end">
        <DataBreakpointChoices {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function DebugDataBreakpointList({
  session,
  showSession
}: {
  session?: DebugSessionInfo
  showSession?: boolean
}) {
  const t = useTranslate()
  const remove = useDebugSessionStore((s) => s.removeDataBreakpoint)
  if (!session?.dataBreakpoints?.length) {
    return null
  }
  return (
    <section className="border-b border-border px-2.5 py-1">
      <h3 className="text-2xs font-medium text-muted-foreground">
        {t('ideDataBreakpoints.title', 'Data breakpoints')}
        {showSession && ` · ${session.name} (#${session.id})`}
      </h3>
      <ul>
        {session.dataBreakpoints.map((bp) => (
          <li key={bp.dataId} className="flex items-start gap-1 py-1">
            <div className="min-w-0 flex-1">
              <TextTooltip text={bp.label}>
                <div className="truncate font-mono text-xs">{bp.label}</div>
              </TextTooltip>
              <div className="text-2xs text-muted-foreground">
                {bp.muted ? t('ideDataBreakpoints.muted', 'Muted') : accessLabel(t, bp.accessType)}
              </div>
              {!bp.verified && !bp.muted && (
                <div role="status" className="wrap-anywhere text-2xs text-muted-foreground">
                  {bp.message || t('ideDataBreakpoints.unverified', 'Unverified by the adapter')}
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label={t('ideDataBreakpoints.remove', 'Remove data breakpoint on {{name}}', {
                name: bp.label
              })}
              onClick={() => void remove(session.id, bp.dataId)}
              className="rounded p-1 text-muted-foreground hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
            >
              <X className="size-3" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
