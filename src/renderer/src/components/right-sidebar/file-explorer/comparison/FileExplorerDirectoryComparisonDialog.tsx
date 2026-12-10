import { useEffect, useRef, useState, type JSX } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { TextTooltip } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import {
  DIRECTORY_COMPARE_MODES,
  type DirectoryCompareMode,
  type DirectoryCompareRow
} from '../../../../../../shared/rpc-contract/editor/openidea-directory-compare'
import type { TreeNode } from '../tree/file-explorer-types'
import { FileExplorerComparisonDialog } from './FileExplorerComparisonDialog'
import { DirectoryComparisonRows } from './DirectoryComparisonRows'
import { childComparisonNode, readDirectoryComparison } from './directory-comparison-client'
import type { FileExplorerComparisonRequest } from './file-explorer-comparison-request'

type LoadState =
  | Awaited<ReturnType<typeof readDirectoryComparison>>
  | { kind: 'loading' | 'error'; message?: string }
const showChoices = ['changes', 'different', 'leftOnly', 'rightOnly', 'all'] as const
type Filter = (typeof showChoices)[number]

export function FileExplorerDirectoryComparisonDialog({
  request,
  onClose,
  onRestoreFocus,
  onOpenFile
}: {
  request: FileExplorerComparisonRequest
  onClose: () => void
  onRestoreFocus: () => void
  onOpenFile: (node: TreeNode) => void
}): JSX.Element {
  const t = useTranslate()
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  const [mode, setMode] = useState<DirectoryCompareMode>('content')
  const [filter, setFilter] = useState<Filter>('changes')
  const [query, setQuery] = useState('')
  const [scan, setScan] = useState(0)
  const openingFile = useRef(false)
  const [fileDiff, setFileDiff] = useState<{
    request: FileExplorerComparisonRequest
    trigger: HTMLButtonElement
  } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    void readDirectoryComparison(request, mode, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) {
          setState(result)
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            kind: 'error',
            message: error instanceof Error ? error.message : String(error)
          })
        }
      }
    )
    return () => controller.abort()
  }, [request, mode, scan])

  function changeMode(value: string) {
    const next = DIRECTORY_COMPARE_MODES.find((item) => item === value)
    if (next && next !== mode) {
      setState({ kind: 'loading' })
      setMode(next)
    }
  }
  function activate(row: DirectoryCompareRow, compare: boolean, trigger: HTMLButtonElement) {
    if (state.kind !== 'compared') {
      return
    }
    try {
      state.assertCurrent()
    } catch (error) {
      setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
      return
    }
    const [left, right] = request.nodes
    const first = row.leftKind === 'file' ? childComparisonNode(left, row.path, request.root) : null
    const second =
      row.rightKind === 'file' ? childComparisonNode(right, row.path, request.root) : null
    if (compare && first && second) {
      setFileDiff({ request: { ...request, nodes: [first, second] }, trigger })
    }
    const file = first ?? second
    if (file && !compare) {
      openingFile.current = true
      onOpenFile(file)
      onClose()
    }
  }

  const modes = {
    content: t('directoryCompare.bytes', 'Binary content'),
    text: t('directoryCompare.text', 'Text'),
    size: t('directoryCompare.size', 'Size'),
    sizeAndTimestamp: t('directoryCompare.sizeTime', 'Size and timestamp')
  }
  const filters = {
    changes: t('directoryCompare.changes', 'All differences'),
    different: t('directoryCompare.different', 'Different'),
    leftOnly: t('directoryCompare.leftOnly', 'Only on left'),
    rightOnly: t('directoryCompare.rightOnly', 'Only on right'),
    all: t('directoryCompare.all', 'All paths')
  }
  const search = query.trim().toLowerCase()
  const rows =
    state.kind === 'compared'
      ? state.rows.filter(
          (row) =>
            (filter === 'all' ||
              (filter === 'changes' ? row.status !== 'equal' : row.status === filter)) &&
            row.path.toLowerCase().includes(search)
        )
      : []
  const loading = state.kind === 'loading'
  const detail =
    state.kind === 'unavailable'
      ? t(
          'directoryCompare.unavailable',
          'Directory comparison needs an updated OpenIDEA service on the workspace host.'
        )
      : state.kind === 'limitReached'
        ? t(
            'directoryCompare.limit',
            'The comparison reached its scan or read limit. Try smaller folders or compare by size.'
          )
        : state.kind === 'error'
          ? state.message
          : undefined
  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          surface="panel"
          className="flex h-[80vh] w-[90vw] max-w-5xl flex-col overflow-hidden sm:max-w-5xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (!openingFile.current) {
              onRestoreFocus()
            }
          }}
        >
          <div className="flex flex-col gap-1 border-b border-border/60 py-3 pl-4 pr-12">
            <DialogTitle>{t('directoryCompare.title', 'Compare Directories')}</DialogTitle>
            <DialogDescription>
              {t('directoryCompare.disk', 'Compares saved files using the workspace ignore rules.')}
            </DialogDescription>
          </div>
          <div className="grid grid-cols-2 divide-x divide-border border-b border-border/60">
            {request.nodes.map((node, index) => (
              <div className="min-w-0 space-y-0.5 px-4 py-2" key={node.path}>
                <p className="text-xs text-muted-foreground">
                  {index === 0
                    ? t('directoryCompare.left', 'Left')
                    : t('directoryCompare.right', 'Right')}
                </p>
                <TextTooltip text={node.relativePath}>
                  <span className="block truncate font-mono text-xs">{node.relativePath}</span>
                </TextTooltip>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-2">
            <Select value={mode} onValueChange={changeMode} disabled={loading}>
              <SelectTrigger size="sm" aria-label={t('directoryCompare.mode', 'Compare by')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIRECTORY_COMPARE_MODES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {modes[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filter}
              onValueChange={(value) => {
                const next = showChoices.find((item) => item === value)
                if (next) {
                  setFilter(next)
                }
              }}
              disabled={state.kind !== 'compared'}
            >
              <SelectTrigger
                size="sm"
                aria-label={t('directoryCompare.filter', 'Filter by status')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {showChoices.map((item) => (
                  <SelectItem key={item} value={item}>
                    {filters[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="min-w-28 flex-1">
              <Input
                aria-label={t('directoryCompare.search', 'Filter paths')}
                placeholder={t('directoryCompare.search', 'Filter paths')}
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={() => {
                setState({ kind: 'loading' })
                setScan((count) => count + 1)
              }}
            >
              {t('directoryCompare.refresh', 'Refresh')}
            </Button>
          </div>
          {loading && (
            <div
              className="flex flex-1 items-center justify-center gap-2 px-4 text-sm text-muted-foreground"
              role="status"
            >
              <Loader2 aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />
              {t('directoryCompare.reading', 'Comparing folders…')}
            </div>
          )}
          {detail && (
            <div
              className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground"
              role="alert"
            >
              {detail}
            </div>
          )}
          {state.kind === 'compared' &&
            (rows.length ? (
              <DirectoryComparisonRows
                key={`${scan}:${mode}:${filter}:${query}`}
                rows={rows}
                onActivate={activate}
              />
            ) : (
              <div
                className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground"
                role="status"
              >
                {!search && filter === 'changes'
                  ? t('directoryCompare.noChanges', 'No differences found.')
                  : t('directoryCompare.noMatches', 'No matching paths.')}
              </div>
            ))}
        </DialogContent>
      </Dialog>
      {fileDiff && (
        <FileExplorerComparisonDialog
          request={fileDiff.request}
          onClose={() => setFileDiff(null)}
          onRestoreFocus={() => fileDiff.trigger.focus({ preventScroll: true })}
        />
      )}
    </>
  )
}
