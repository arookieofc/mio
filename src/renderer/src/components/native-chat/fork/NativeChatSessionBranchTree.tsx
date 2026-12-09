import { Check, GitFork, Loader2 } from 'lucide-react'
import { useContext, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { NativeChatHeldTextSessionContext } from '../markdown/native-chat-reply-reveals'
import { NativeChatForkedFromContext } from '../messages/actions/native-chat-fork-context'
import { useNativeChatBranchLineage } from './use-native-chat-branch-lineage'
import type {
  NativeChatBranchLineage,
  NativeChatBranchLineageNode
} from './native-chat-branch-lineage-model'

function nodeName(node: NativeChatBranchLineageNode, fallback: string): string {
  return node.name ?? fallback
}

function LineageNodeRow({
  node,
  relation,
  current,
  canOpen,
  onOpen
}: {
  node: NativeChatBranchLineageNode
  relation: string
  current: boolean
  canOpen: boolean
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const unnamed = t('components.native-chat.branchLineage.unnamed', 'Untitled chat')
  const name = nodeName(node, unnamed)
  const body = (
    <>
      <GitFork aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0 flex-1 break-words text-foreground">{name}</span>
      <span className="shrink-0 text-2xs text-muted-foreground">{relation}</span>
      {current ? <Check aria-hidden className="size-3.5 shrink-0 text-muted-foreground" /> : null}
    </>
  )
  if (current) {
    return (
      <div aria-current="true" className="flex w-full items-center gap-2 px-2 py-1.5 text-xs">
        {body}
      </div>
    )
  }
  return (
    <button
      type="button"
      disabled={!canOpen}
      onClick={onOpen}
      className={cn(
        'flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs outline-none transition-colors motion-reduce:transition-none',
        canOpen
          ? 'hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
          : 'cursor-default opacity-70'
      )}
    >
      {body}
    </button>
  )
}

function LineageSection({
  title,
  nodes,
  relation,
  currentId,
  canOpen,
  onOpen
}: {
  title: string
  nodes: readonly NativeChatBranchLineageNode[]
  relation: string
  currentId: string
  canOpen: boolean
  onOpen: (sessionId: string) => void
}): React.JSX.Element | null {
  if (nodes.length === 0) {
    return null
  }
  return (
    <section>
      <h3 className="px-2 pt-2 pb-1 font-mono text-3xs uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <ul className="divide-y divide-border/50">
        {nodes.map((node) => (
          <li key={node.sessionId}>
            <LineageNodeRow
              node={node}
              relation={relation}
              current={node.sessionId === currentId}
              canOpen={canOpen}
              onOpen={() => onOpen(node.sessionId)}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function BranchBody({
  lineage,
  sourceSessionId,
  canOpen,
  onOpen
}: {
  lineage: NativeChatBranchLineage
  sourceSessionId: string
  canOpen: boolean
  onOpen: (sessionId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const current = lineage.current
  return (
    <>
      <div className="border-b border-border/50 px-3 py-2">
        <p className="text-sm font-medium text-foreground">
          {t('components.native-chat.branchLineage.title', 'Fork lineage')}
        </p>
        <p className="mt-0.5 text-2xs text-muted-foreground">
          {t(
            'components.native-chat.branchLineage.readOnly',
            'Read-only map of forks this host reports.'
          )}
        </p>
      </div>
      {lineage.missingParentId ? (
        <p className="break-words px-3 py-2 text-2xs text-muted-foreground">
          {t(
            'components.native-chat.branchLineage.sourceMissing',
            'The source chat isn’t in this host’s records, so its earlier ancestry is unavailable.'
          )}
        </p>
      ) : null}
      {lineage.cycles.length > 0 ? (
        <p className="break-words px-3 py-2 text-2xs text-muted-foreground">
          {t(
            'components.native-chat.branchLineage.cycle',
            'A fork link points back on itself. Mio shows each chat once.'
          )}
        </p>
      ) : null}
      {lineage.ancestors.length > 0 ? (
        <div className="border-b border-border/50">
          <LineageSection
            title={t('components.native-chat.branchLineage.ancestors', 'Ancestors')}
            nodes={lineage.ancestors}
            relation={t('components.native-chat.branchLineage.parent', 'parent')}
            currentId={current?.sessionId ?? sourceSessionId}
            canOpen={canOpen}
            onOpen={onOpen}
          />
        </div>
      ) : null}
      <div className="border-b border-border/50">
        <LineageSection
          title={t('components.native-chat.branchLineage.currentSection', 'This chat')}
          nodes={current ? [current] : []}
          relation={t('components.native-chat.branchLineage.current', 'current')}
          currentId={current?.sessionId ?? sourceSessionId}
          canOpen={false}
          onOpen={onOpen}
        />
      </div>
      {lineage.siblings.length > 0 || lineage.children.length > 0 ? (
        <div className="border-b border-border/50">
          {lineage.siblings.length > 0 ? (
            <LineageSection
              title={t('components.native-chat.branchLineage.siblings', 'Sibling forks')}
              nodes={lineage.siblings}
              relation={t('components.native-chat.branchLineage.fork', 'fork')}
              currentId={current?.sessionId ?? sourceSessionId}
              canOpen={canOpen}
              onOpen={onOpen}
            />
          ) : null}
          {lineage.children.length > 0 ? (
            <LineageSection
              title={t('components.native-chat.branchLineage.children', 'Forks of this chat')}
              nodes={lineage.children}
              relation={t('components.native-chat.branchLineage.child', 'child')}
              currentId={current?.sessionId ?? sourceSessionId}
              canOpen={canOpen}
              onOpen={onOpen}
            />
          ) : null}
        </div>
      ) : null}
      {lineage.ancestors.length === 0 &&
      lineage.siblings.length === 0 &&
      lineage.children.length === 0 &&
      !lineage.missingParentId &&
      lineage.cycles.length === 0 ? (
        <p className="break-words px-3 py-3 text-2xs text-muted-foreground">
          {t(
            'components.native-chat.branchLineage.single',
            'No other forks are known for this chat yet.'
          )}
        </p>
      ) : null}
      {!canOpen && lineage.ancestors.length > 0 ? (
        <p className="break-words px-3 py-2 text-2xs text-muted-foreground">
          {t(
            'components.native-chat.branchLineage.openUnavailable',
            'Open chats here once this pane can reach them again.'
          )}
        </p>
      ) : null}
    </>
  )
}

/** A compact pill beside "Forked from": real parent, siblings, and children on this host. */
export function NativeChatSessionBranchTree({
  sourceSessionId
}: {
  sourceSessionId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const sessionId = useContext(NativeChatHeldTextSessionContext)
  const openForkSource = useContext(NativeChatForkedFromContext)
  const { available, lineage, read } = useNativeChatBranchLineage(sessionId)
  const [open, setOpen] = useState(false)
  const [inspection, setInspection] = useState<NativeChatBranchLineage | null>(null)
  if (!sessionId) {
    return null
  }
  const shown = inspection ?? lineage
  const relativeCount = shown
    ? shown.ancestors.length + shown.siblings.length + shown.children.length
    : 0
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setInspection(read?.() ?? null)
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t(
            'components.native-chat.branchLineage.trigger',
            'Show fork lineage for this chat'
          )}
          aria-expanded={open}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-2xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
        >
          <GitFork aria-hidden className="size-3" />
          {t('components.native-chat.branchLineage.triggerShort', 'Lineage')}
          {relativeCount > 0 ? <span className="tabular-nums">{relativeCount}</span> : null}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        side="top"
        sideOffset={6}
        collisionPadding={8}
        className="w-72 max-w-(--radix-popover-content-available-width)"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {!available ? (
          <p className="break-words px-3 py-3 text-2xs text-muted-foreground">
            {t(
              'components.native-chat.branchLineage.unavailable',
              'This chat’s host isn’t connected here, so its fork history can’t be read.'
            )}
          </p>
        ) : shown ? (
          <BranchBody
            lineage={shown}
            sourceSessionId={sourceSessionId}
            canOpen={Boolean(openForkSource)}
            onOpen={(id) => {
              openForkSource?.(id)
              setOpen(false)
            }}
          />
        ) : (
          <p className="flex items-center gap-2 break-words px-3 py-3 text-2xs text-muted-foreground">
            <Loader2
              aria-hidden
              className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
            />
            {t('components.native-chat.branchLineage.loading', 'Looking up this chat’s forks…')}
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}
