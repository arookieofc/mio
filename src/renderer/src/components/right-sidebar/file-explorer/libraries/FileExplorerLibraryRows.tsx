import { useState, type KeyboardEvent } from 'react'
import { Archive, ChevronRight, LibraryBig, Loader2 } from 'lucide-react'
import { WorkspaceFileIcon } from '@/components/WorkspaceFileIcon'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  OpenIdeaLibraryTreeEntry,
  OpenIdeaLibraryTreeGroup
} from '../../../../../../shared/rpc-contract/editor/openidea-library-tree'
import type { FileExplorerLibraryRequest } from './file-explorer-library-client'

const rowClass =
  'group flex h-6 w-full items-center gap-1.5 pr-2 text-left text-xs hover:bg-accent focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-ring'
const chevronClass = 'size-3 shrink-0 text-muted-foreground group-data-[state=open]:rotate-90'
const rowSelector = '[data-library-tree-row]'

export function navigateFileExplorerLibraryRows(event: KeyboardEvent<HTMLDivElement>) {
  const row =
    event.target instanceof Element && event.target.closest<HTMLButtonElement>(rowSelector)
  if (!row || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(rowSelector)].filter(
      (button) => !button.disabled && button.getClientRects().length > 0
    )
    rows[rows.indexOf(row) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    const expanded = row.getAttribute('aria-expanded')
    if (
      (event.key === 'ArrowRight' && expanded === 'false') ||
      (event.key === 'ArrowLeft' && expanded === 'true')
    ) {
      row.click()
    } else if (event.key === 'ArrowRight' && expanded === 'true') {
      row.nextElementSibling?.querySelector<HTMLButtonElement>(rowSelector)?.focus()
    } else if (event.key === 'ArrowLeft') {
      const parent = row.closest('[data-slot="collapsible-content"]')?.previousElementSibling
      if (parent instanceof HTMLButtonElement && parent.matches(rowSelector)) {
        parent.focus()
      }
    }
  } else {
    return
  }
  event.preventDefault()
}

type LibraryNodeProps = {
  root: string
  segments: string[]
  name: string
  archive?: boolean
  request: FileExplorerLibraryRequest
  openSource: (root: string, segments: string[]) => Promise<void>
}

type Entries = {
  entries: OpenIdeaLibraryTreeEntry[]
  nextOffset: number | null
  incomplete: boolean
}

function FileExplorerLibraryFile({ root, segments, name, openSource }: LibraryNodeProps) {
  const [pending, setPending] = useState(false)
  return (
    <button
      type="button"
      data-library-tree-row=""
      className={rowClass}
      style={{ paddingInlineStart: (Math.min(segments.length, 7) + 1) * 12 + 18 }}
      disabled={pending}
      aria-busy={pending || undefined}
      title={name}
      onClick={() => {
        setPending(true)
        void openSource(root, segments).finally(() => setPending(false))
      }}
    >
      <WorkspaceFileIcon path={name} />
      <span className="truncate">{name}</span>
    </button>
  )
}

function FileExplorerLibraryDirectory({
  root,
  segments,
  name,
  archive,
  request,
  openSource
}: LibraryNodeProps) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [page, setPage] = useState<Entries>()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const offset = page?.nextOffset ?? 0
  async function load() {
    if (pending) {
      return
    }
    setPending(true)
    setFailed(false)
    const result = await request({ kind: 'children', root, segments, offset })
    if (result?.kind === 'entries') {
      setPage((current) => ({
        ...result,
        entries: [
          ...(current?.entries ?? []),
          ...result.entries.filter(
            (entry) => !current?.entries.some((previous) => previous.name === entry.name)
          )
        ]
      }))
    } else {
      setFailed(true)
    }
    setPending(false)
  }
  return (
    <Collapsible
      open={open}
      onOpenChange={(expanded) => {
        setOpen(expanded)
        if (expanded && !page) {
          void load()
        }
      }}
    >
      <CollapsibleTrigger
        data-library-tree-row=""
        variant="sidebar-section"
        style={{ paddingInlineStart: (Math.min(segments.length, 7) + 1) * 12 }}
        title={name}
      >
        <ChevronRight className={chevronClass} aria-hidden="true" />
        {archive ? (
          <Archive className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        ) : (
          <WorkspaceFileIcon path={name} directory open={open} />
        )}
        <span className="truncate">{name}</span>
        {pending && <Loader2 className="ml-auto size-3 shrink-0 animate-spin" aria-hidden="true" />}
      </CollapsibleTrigger>
      <CollapsibleContent>
        {page?.entries.map((entry) => {
          const Node = entry.isDirectory ? FileExplorerLibraryDirectory : FileExplorerLibraryFile
          return (
            <Node
              key={entry.name}
              root={root}
              segments={[...segments, entry.name]}
              name={entry.name}
              request={request}
              openSource={openSource}
            />
          )
        })}
        {failed || (page && page.nextOffset !== null) ? (
          <button
            type="button"
            className={cn(rowClass, 'text-muted-foreground')}
            style={{ paddingInlineStart: (segments.length + 3) * 12 }}
            disabled={pending}
            onClick={() => void load()}
          >
            {failed
              ? t('ideLibraries.retryFolder', 'Retry loading folder')
              : t('ideLibraries.more', 'Show more')}
          </button>
        ) : page?.incomplete || page?.entries.length === 0 ? (
          <div
            className="px-2 py-1 text-xs text-muted-foreground"
            style={{ paddingInlineStart: (segments.length + 3) * 12 }}
          >
            {page.incomplete
              ? t('ideLibraries.folderLimit', 'Folder listing limit reached')
              : t('ideLibraries.emptyFolder', 'No source files')}
          </div>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  )
}

export function FileExplorerLibraryGroup({
  group,
  request,
  openSource
}: Pick<LibraryNodeProps, 'request' | 'openSource'> & { group: OpenIdeaLibraryTreeGroup }) {
  return (
    <Collapsible>
      <CollapsibleTrigger data-library-tree-row="" variant="sidebar-section" title={group.name}>
        <ChevronRight className={chevronClass} aria-hidden="true" />
        <LibraryBig className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate">{group.name}</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {group.roots.map((root) => (
          <FileExplorerLibraryDirectory
            key={root.id}
            root={root.id}
            segments={[]}
            name={root.name}
            archive={root.archive}
            request={request}
            openSource={openSource}
          />
        ))}
      </CollapsibleContent>
    </Collapsible>
  )
}
