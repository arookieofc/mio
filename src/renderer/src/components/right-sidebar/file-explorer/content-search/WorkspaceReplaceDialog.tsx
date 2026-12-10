import { runWithFinally } from '@/lib/run-with-finally'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import type { FileSearchResultOwner } from '@/lib/files/search/file-search-result-owner'
import type { SearchResult } from '../../../../../../shared/file-search/code-search-types'
import {
  WORKSPACE_REPLACE_MAX_FILES,
  WORKSPACE_REPLACE_MAX_TEXT,
  type OpenIdeaReplaceRequest
} from '../../../../../../shared/rpc-contract/editor/openidea-replace'
import type { OpenIdeaStructuralFile } from '../../../../../../shared/rpc-contract/editor/openidea-structural'
import { WorkspaceEditFileList } from '../../../editor/code-intelligence/WorkspaceEditFileList'
import { previewSearchReplace } from './openidea-search-replace'

export type WorkspaceReplaceSource = {
  owner: FileSearchResultOwner
  results: SearchResult
  pattern: string
} & (
  | Omit<OpenIdeaReplaceRequest, 'files' | 'pattern' | 'replacement'>
  | { structural: { language: string; pairingRevision?: number; files: OpenIdeaStructuralFile[] } }
)

function matchId(path: string, index: number) {
  return JSON.stringify([path, index])
}

type Preview = Awaited<ReturnType<typeof previewSearchReplace>>

export function WorkspaceReplaceDialog({
  source,
  onChanged,
  onClose,
  onRestoreFocus
}: {
  source: WorkspaceReplaceSource
  onChanged: () => void
  onClose: () => void
  onRestoreFocus: () => void
}) {
  const t = useTranslate()
  const fieldId = useId()
  const candidates = source.results.files.filter((file) => file.matches.length > 0)
  const structural = 'structural' in source ? source.structural : null
  const [excludedMatches, setExcludedMatches] = useState(() => new Set<string>())
  const [replacement, setReplacement] = useState('')
  const [included, setIncluded] = useState(
    () =>
      new Set(
        candidates.length <= WORKSPACE_REPLACE_MAX_FILES
          ? candidates.map((file) => file.relativePath)
          : []
      )
  )
  const selectedStructuralFiles = structural?.files.flatMap((file) => {
    if (!included.has(file.relativePath)) {
      return []
    }
    const matches = file.matches.filter(
      (_, index) => !excludedMatches.has(matchId(file.relativePath, index))
    )
    return matches.length ? [{ ...file, matches }] : []
  })
  const hasSelectedMatches = selectedStructuralFiles
    ? selectedStructuralFiles.length > 0
    : included.size > 0
  const title = structural
    ? t('ideStructural.replace', 'Structural Replace')
    : t('workspaceReplace.title', 'Replace in Files')
  const [preview, setPreview] = useState<Preview>()
  const [phase, setPhase] = useState<'preview' | 'applied' | 'undone'>('preview')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(false)

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  useEffect(() => () => preview?.edit.dispose(), [preview])

  async function run<T>(operation: () => Promise<T>): Promise<T | undefined> {
    setBusy(true)
    setError('')
    return runWithFinally(
      async () => {
        try {
          return await operation()
        } catch (error) {
          setError(error instanceof Error ? error.message : String(error))
          return undefined
        }
      },
      () => {
        setBusy(false)
      }
    )
  }

  async function prepare() {
    const { pattern, owner, results } = source
    const result = await run(() =>
      'structural' in source
        ? previewSearchReplace(
            owner,
            {
              pattern,
              replacement,
              language: source.structural.language,
              files:
                selectedStructuralFiles?.map(({ relativePath, matches }) => ({
                  relativePath,
                  matches: matches.map(({ range, digest }) => ({ range, digest }))
                })) ?? []
            },
            source.structural.pairingRevision
          )
        : previewSearchReplace(owner, {
            pattern,
            replacement,
            caseSensitive: source.caseSensitive,
            wholeWord: source.wholeWord,
            useRegex: source.useRegex,
            files: results.files
              .filter(({ relativePath }) => included.has(relativePath))
              .map((file) => ({
                relativePath: file.relativePath,
                matches: file.matches.map(({ line, column, matchLength }) => ({
                  line: line - 1,
                  col: column - 1,
                  length: matchLength
                }))
              }))
          })
    )
    if (!result) {
      return
    }
    if (!active.current) {
      result.edit.dispose()
      return
    }
    setPreview(result)
  }

  async function commit() {
    if (!preview) {
      return
    }
    const nextPhase = await run(async () => {
      if (phase === 'applied') {
        await preview.edit.undo()
        return 'undone'
      }
      await preview.edit.apply()
      return 'applied'
    })
    if (nextPhase) {
      setPhase(nextPhase)
      onChanged()
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose()
        }
      }}
    >
      <DialogContent
        size="list"
        phoneSheet
        scrollable
        showCloseButton={!busy}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onRestoreFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="break-words">
            {t('workspaceReplace.search', 'Find: {{query}}', { query: source.pattern })}
          </DialogDescription>
        </DialogHeader>
        {!preview ? (
          <>
            <div className="grid gap-2">
              <Label htmlFor={fieldId}>{t('workspaceReplace.replacement', 'Replace with')}</Label>
              {structural ? (
                <Textarea
                  id={fieldId}
                  variant="code"
                  value={replacement}
                  maxLength={WORKSPACE_REPLACE_MAX_TEXT}
                  disabled={busy}
                  spellCheck={false}
                  onChange={(event) => setReplacement(event.currentTarget.value)}
                />
              ) : (
                <Input
                  id={fieldId}
                  value={replacement}
                  maxLength={WORKSPACE_REPLACE_MAX_TEXT}
                  disabled={busy}
                  onChange={(event) => setReplacement(event.currentTarget.value)}
                />
              )}
              {structural && (
                <p className="text-xs text-muted-foreground">
                  {t(
                    'ideStructural.replaceHelp',
                    'Use the same named placeholders in the replacement.'
                  )}
                </p>
              )}
              {'useRegex' in source && source.useRegex && (
                <p className="text-xs text-muted-foreground">
                  {t('workspaceReplace.captures', 'Use $1, $2, and so on for capture groups.')}
                </p>
              )}
            </div>
            {source.results.truncated && (
              <p className="text-xs text-muted-foreground">
                {t(
                  'workspaceReplace.truncated',
                  'The search reached its result limit. This replaces only the listed matches.'
                )}
              </p>
            )}
            {candidates.length > WORKSPACE_REPLACE_MAX_FILES && (
              <p className="text-xs text-muted-foreground">
                {t('workspaceReplace.limit', 'Choose up to {{count}} files for one replacement.', {
                  count: WORKSPACE_REPLACE_MAX_FILES
                })}
              </p>
            )}
            <fieldset className="min-w-0">
              <legend className="mb-1 text-sm font-medium">
                {t('workspaceReplace.files', 'Files to include')}
              </legend>
              <ul className="max-h-52 overflow-y-auto scrollbar-sleek">
                {candidates.map((file) => (
                  <li key={file.relativePath}>
                    <label className="flex min-w-0 items-center gap-2 rounded-sm px-1 py-1.5 text-xs hover:bg-accent">
                      <Checkbox
                        checked={included.has(file.relativePath)}
                        disabled={
                          busy ||
                          (!included.has(file.relativePath) &&
                            included.size >= WORKSPACE_REPLACE_MAX_FILES)
                        }
                        onCheckedChange={(checked) =>
                          setIncluded((current) => {
                            const next = new Set(current)
                            if (checked === true) {
                              next.add(file.relativePath)
                            } else {
                              next.delete(file.relativePath)
                            }
                            return next
                          })
                        }
                      />
                      <span className="min-w-0 flex-1 break-all">{file.relativePath}</span>
                      <span className="text-muted-foreground">{file.matches.length}</span>
                    </label>
                    {structural && included.has(file.relativePath) && file.matches.length > 1 && (
                      <details className="pl-5">
                        <summary className="cursor-pointer py-1 text-xs text-muted-foreground">
                          {t('ideStructural.selectMatches', 'Choose individual matches')}
                        </summary>
                        {file.matches.map((match, index) => {
                          const id = matchId(file.relativePath, index)
                          return (
                            <label key={id} className="flex items-start gap-2 py-1 text-xs">
                              <Checkbox
                                checked={!excludedMatches.has(id)}
                                disabled={busy}
                                onCheckedChange={(checked) =>
                                  setExcludedMatches((current) => {
                                    const next = new Set(current)
                                    if (checked === true) {
                                      next.delete(id)
                                    } else {
                                      next.add(id)
                                    }
                                    return next
                                  })
                                }
                              />
                              <span className="min-w-0 break-words font-mono">
                                {match.line}:{match.column} {match.lineContent}
                              </span>
                            </label>
                          )
                        })}
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </fieldset>
          </>
        ) : (
          <>
            <p className="text-sm" role="status">
              {phase === 'preview'
                ? t('workspaceReplace.review', 'Review the changes before applying them.')
                : phase === 'applied'
                  ? t('workspaceReplace.applied', 'Replacements applied.')
                  : t('workspaceReplace.undone', 'Replacements undone.')}
            </p>
            <WorkspaceEditFileList files={preview.files} originals={preview.originals} />
          </>
        )}
        {error && (
          <p className="text-sm text-destructive break-words" role="alert">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t('workspaceReplace.close', 'Close')}
          </Button>
          {preview && phase === 'preview' && !preview.edit.awaitingReceipt && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setPreview(undefined)
                setError('')
              }}
            >
              {t('workspaceReplace.back', 'Back')}
            </Button>
          )}
          {!preview ? (
            <Button disabled={busy || !hasSelectedMatches} onClick={() => void prepare()}>
              {busy
                ? t('workspaceReplace.preparing', 'Preparing preview…')
                : t('workspaceReplace.preview', 'Preview')}
            </Button>
          ) : (
            (phase === 'preview' || (phase === 'applied' && preview.edit.canUndo)) && (
              <Button disabled={busy} onClick={() => void commit()}>
                {busy
                  ? t('workspaceReplace.working', 'Updating files…')
                  : phase === 'applied'
                    ? t('ideFix.undo', 'Undo workspace edit')
                    : t('workspaceReplace.apply', 'Apply replacements')}
              </Button>
            )
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
