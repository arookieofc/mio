import { useEffect, useState } from 'react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import type { EditorHierarchyRequest } from '@/store/code-intelligence/code-intelligence-types'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import type {
  OpenIdeaHierarchyDirection,
  OpenIdeaHierarchyItem
} from '../../../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'
import { TextTooltip } from '@/components/ui/tooltip'

function close() {
  useCodeIntelligenceStore.setState({ hierarchyRequest: null })
}

function HierarchyResults({
  request,
  item,
  direction,
  explore
}: {
  request: EditorHierarchyRequest
  item?: OpenIdeaHierarchyItem
  direction: OpenIdeaHierarchyDirection
  explore: (next: OpenIdeaHierarchyItem) => void
}) {
  const t = useTranslate()
  const [result, setResult] = useState<Awaited<ReturnType<typeof request.load>>>()
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    void request
      .load(direction, item)
      .then((value) => {
        if (current) {
          setResult(value)
        }
      })
      .catch((reason) => {
        if (current) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      })
    return () => {
      current = false
    }
  }, [request, item, direction])
  const types = request.mode === 'type'
  const { workspace } = request.origin
  async function jump(filePath: string, pos: OpenIdeaPosition) {
    if (!(await result?.isCurrent())) {
      setError(
        types
          ? t('ideTypes.changed', 'The workspace or document changed. Reopen the type hierarchy.')
          : t('ideCalls.changed', 'The workspace or document changed. Reopen the call hierarchy.')
      )
      return
    }
    if (useCodeIntelligenceStore.getState().hierarchyRequest !== request) {
      return
    }
    close()
    useCodeIntelligenceStore
      .getState()
      .jumpToLocation(
        { workspace, filePath, line: pos.line + 1, column: pos.col + 1 },
        request.origin
      )
  }
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    )
  }
  if (!result) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {types
          ? t('ideTypes.loading', 'Finding related types…')
          : t('ideCalls.loading', 'Finding calls…')}
      </p>
    )
  }
  return (
    <>
      {result.root && (
        <TextTooltip text={result.root.name}>
          <h3 className="truncate font-mono text-sm font-medium">{result.root.name}</h3>
        </TextTooltip>
      )}
      {result.incomplete && (
        <p role="status" className="text-xs text-muted-foreground">
          {types
            ? t('ideTypes.partial', 'Some related types are outside this workspace.')
            : t('ideCalls.partial', 'Showing available workspace calls. Results are incomplete.')}
        </p>
      )}
      {!result.items.length && (
        <p className="text-sm text-muted-foreground">
          {types
            ? direction === 'incoming'
              ? t('ideTypes.noParents', 'No supertypes found in this workspace.')
              : t('ideTypes.noChildren', 'No subtypes found in this workspace.')
            : t('ideCalls.empty', 'No calls found in this direction.')}
        </p>
      )}
      {result.items.length > 0 && (
        <ul className="max-h-[50dvh] divide-y divide-border overflow-y-auto scrollbar-sleek">
          {result.items.map((next) => {
            const pos = next.selectionRange.start
            const path = relativePathInsideRoot(workspace.root, next.path)
            const sitePath = next.fromPath ?? next.path
            const relativeSite = relativePathInsideRoot(workspace.root, sitePath)
            return (
              <li className="py-1" key={JSON.stringify([next.path, pos.line, pos.col, next.name])}>
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    className="min-w-0 flex-1 rounded px-2 py-1 text-left hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring"
                    onClick={() => void jump(next.path, pos)}
                  >
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate font-mono text-sm">{next.name}</span>
                      {types && next.detail && (
                        <span className="truncate text-xs text-muted-foreground">
                          {next.detail}
                        </span>
                      )}
                    </span>
                    <TextTooltip text={path ?? undefined}>
                      <span className="block truncate text-xs text-muted-foreground">
                        {path}:{pos.line + 1}
                      </span>
                    </TextTooltip>
                  </button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => explore(next)}
                    aria-label={
                      types
                        ? t('ideTypes.explore', 'Explore hierarchy for {{name}}', {
                            name: next.name
                          })
                        : t('ideCalls.exploreSymbol', 'Explore calls for {{name}}', {
                            name: next.name
                          })
                    }
                  >
                    {t('ideCalls.explore', 'Explore')}
                    <ChevronRight />
                  </Button>
                </div>
                {relativeSite && next.fromRanges.length > 0 && (
                  <details className="mx-2 text-xs text-muted-foreground">
                    <summary className="cursor-pointer py-1">
                      {t('ideCalls.sites', 'Call sites')} ({next.fromRanges.length})
                    </summary>
                    {next.fromRanges.map(({ start, end }) => (
                      <button
                        key={JSON.stringify([start.line, start.col, end.line, end.col])}
                        type="button"
                        className="block max-w-full truncate rounded px-2 py-1 text-left hover:bg-accent hover:text-accent-foreground"
                        onClick={() => void jump(sitePath, start)}
                      >
                        {relativeSite}:{start.line + 1}:{start.col + 1}
                      </button>
                    ))}
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

export function SymbolHierarchyDialog({ request }: { request: EditorHierarchyRequest }) {
  const t = useTranslate()
  const [direction, setDirection] = useState<OpenIdeaHierarchyDirection>('incoming')
  const [trail, setTrail] = useState<OpenIdeaHierarchyItem[]>([])
  const current = trail.at(-1)
  const [attempt, retry] = useState(0)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
    >
      <DialogContent size="list" showCloseButton phoneSheet scrollable>
        <DialogHeader>
          <DialogTitle>
            {request.mode === 'type'
              ? t('ideTypes.title', 'Type Hierarchy')
              : t('ideCalls.title', 'Call Hierarchy')}
          </DialogTitle>
          <DialogDescription className="break-all">
            {relativePathInsideRoot(
              request.origin.workspace.root,
              current?.path ?? request.origin.filePath
            )}
            :{current ? current.selectionRange.start.line + 1 : request.origin.line}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-1">
          {current && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t('ideCalls.back', 'Back one level')}
              onClick={() => setTrail(trail.slice(0, -1))}
            >
              <ArrowLeft />
            </Button>
          )}
          {(['incoming', 'outgoing'] as const).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={direction === value ? 'secondary' : 'ghost'}
              aria-pressed={direction === value}
              onClick={() => setDirection(value)}
            >
              {request.mode === 'type'
                ? value === 'incoming'
                  ? t('ideTypes.parents', 'Supertypes')
                  : t('ideTypes.children', 'Subtypes')
                : value === 'incoming'
                  ? t('ideCalls.incoming', 'Incoming calls')
                  : t('ideCalls.outgoing', 'Outgoing calls')}
            </Button>
          ))}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => retry((v) => v + 1)}>
            {t('ideCalls.refresh', 'Refresh')}
          </Button>
        </div>
        <HierarchyResults
          key={JSON.stringify([direction, current?.path, current?.selectionRange, attempt])}
          request={request}
          direction={direction}
          item={current}
          explore={(next) => setTrail([...trail, next])}
        />
      </DialogContent>
    </Dialog>
  )
}
