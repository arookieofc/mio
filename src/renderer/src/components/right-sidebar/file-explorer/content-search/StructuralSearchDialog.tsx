import { runWithFinally } from '@/lib/run-with-finally'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { openEditorSource } from '@/lib/editor/file-operations/editor-source-location'
import { useTranslate } from '@/i18n/use-translate'
import { WORKSPACE_REPLACE_MAX_TEXT } from '../../../../../../shared/rpc-contract/editor/openidea-replace'
import type { OpenIdeaStructuralResult } from '../../../../../../shared/rpc-contract/editor/openidea-structural'
import { SearchResultsPane } from './SearchResultsPane'
import { buildSearchRows } from './search-rows'
import { projectStructuralMatches, searchWorkspaceStructure } from './openidea-structural-search'
import type { OpenIdeaSearchScope } from './openidea-search-owner'

type Languages = Extract<OpenIdeaStructuralResult, { kind: 'languages' }>['languages']
type SearchForm = { language: string; pattern: string; directory: string }
type SearchRun = {
  form: SearchForm
  result: Extract<OpenIdeaStructuralResult, { kind: 'matches' }>
  collapsed: Set<string>
}

export function StructuralSearchDialog({
  scope,
  initialLanguage,
  onClose,
  onRestoreFocus
}: {
  scope: OpenIdeaSearchScope | null
  initialLanguage?: string
  onClose: () => void
  onRestoreFocus: () => void
}) {
  const t = useTranslate()
  const prefix = useId()
  const unavailable = t(
    'ideStructural.unavailable',
    'Structural search requires an updated IDE service on the workspace host.'
  )
  const [languages, setLanguages] = useState<Languages>()
  const [form, setForm] = useState<SearchForm>({ language: '', pattern: '', directory: '' })
  const [languageError, setLanguageError] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [run, setRun] = useState<SearchRun>()
  const request = useRef<AbortController | null>(null)
  const resultsScroll = useRef<HTMLDivElement>(null)
  const queryRef = useRef<HTMLTextAreaElement>(null)
  const openingMatch = useRef(false)
  const updateForm = (field: keyof SearchForm, value: string) =>
    setForm((current) => ({ ...current, [field]: value }))
  const language =
    languages?.find(({ id }) => id === form.language)?.id ??
    languages?.find(({ id }) => id === initialLanguage)?.id ??
    languages?.find(({ id }) => id === 'typescript')?.id ??
    languages?.[0]?.id ??
    ''
  useEffect(() => {
    if (!scope) {
      return
    }
    const controller = new AbortController()
    void scope
      .request<OpenIdeaStructuralResult>(
        'editor.structuralSearch',
        {
          expectedRoot: scope.workspace.root,
          operation: { kind: 'languages' }
        },
        controller.signal
      )
      .then((reply) => {
        if (controller.signal.aborted) {
          return
        }
        if (reply.kind !== 'languages' || !reply.languages.length) {
          setLanguageError(true)
        } else {
          setLanguages(reply.languages)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLanguageError(true)
        }
      })
    return () => controller.abort()
  }, [scope])

  useEffect(() => () => request.current?.abort(), [])

  function stopSearch() {
    request.current?.abort()
    request.current = null
    setPending(false)
  }

  async function search(query: SearchForm) {
    if (!scope || !query.pattern.trim() || !query.language) {
      return
    }
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError('')
    await runWithFinally(
      async () => {
        try {
          const reply = await searchWorkspaceStructure(
            scope,
            {
              kind: 'search',
              language: query.language,
              pattern: query.pattern.trim(),
              directory: query.directory.trim() || undefined
            },
            controller.signal
          )
          if (!controller.signal.aborted && reply.kind === 'matches') {
            setRun({ result: reply, form: query, collapsed: new Set() })
          } else if (!controller.signal.aborted) {
            setError(unavailable)
          }
        } catch (error) {
          if (!controller.signal.aborted) {
            setError(error instanceof Error ? error.message : String(error))
          }
        }
      },
      () => {
        if (request.current === controller) {
          request.current = null
          setPending(false)
        }
      }
    )
  }

  const results =
    scope && run
      ? projectStructuralMatches(scope.workspace.root, run.result.files, run.result.truncated)
      : null
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent
        size="list"
        phoneSheet
        scrollable
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          queryRef.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (!openingMatch.current) {
            onRestoreFocus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('ideStructural.search', 'Structural Search')}</DialogTitle>
          <DialogDescription>
            {t(
              'ideStructural.help',
              'Match a statement or expression. Use $name$ for a named part of the code.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!pending) {
              void search({ ...form, language })
            }
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={`${prefix}-language`}>
                {t('ideStructural.language', 'Language')}
              </Label>
              <Select
                value={language}
                disabled={!languages || pending}
                onValueChange={(next) => {
                  if (next) {
                    updateForm('language', next)
                  }
                }}
              >
                <SelectTrigger id={`${prefix}-language`}>
                  <SelectValue placeholder={t('ideStructural.loading', 'Loading languages…')} />
                </SelectTrigger>
                <SelectContent>
                  {languages?.map(({ id, name }) => (
                    <SelectItem key={id} value={id}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={`${prefix}-folder`}>{t('ideStructural.folder', 'Folder')}</Label>
              <Input
                id={`${prefix}-folder`}
                value={form.directory}
                maxLength={4096}
                disabled={pending}
                placeholder={t('ideStructural.wholeWorkspace', 'Whole workspace')}
                onChange={(event) => updateForm('directory', event.currentTarget.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${prefix}-pattern`}>
              {t('ideStructural.pattern', 'Search template')}
            </Label>
            <Textarea
              id={`${prefix}-pattern`}
              ref={queryRef}
              variant="code"
              value={form.pattern}
              spellCheck={false}
              maxLength={WORKSPACE_REPLACE_MAX_TEXT}
              disabled={pending}
              placeholder={t('ideStructural.example', 'console.log($value$)')}
              onChange={(event) => updateForm('pattern', event.currentTarget.value)}
            />
          </div>
          {(!scope || languageError || error) && (
            <p role="alert" className="break-words text-sm text-destructive">
              {error || unavailable}
            </p>
          )}
          <DialogFooter>
            {pending && (
              <Button type="button" variant="ghost" onClick={stopSearch}>
                {t('ideStructural.stop', 'Stop search')}
              </Button>
            )}
            <Button type="submit" disabled={!language || !form.pattern.trim() || pending}>
              {pending
                ? t('ideStructural.searching', 'Searching…')
                : t('ideStructural.find', 'Find matches')}
            </Button>
          </DialogFooter>
        </form>
        {scope && run && results && (
          <div className="flex h-56 min-h-0 flex-col overflow-hidden rounded-md border border-border">
            <SearchResultsPane
              results={results}
              hasCommittedResults
              loading={pending}
              query={run.form.pattern}
              rows={buildSearchRows(results, run.collapsed)}
              scrollRef={resultsScroll}
              onToggleCollapsedFile={(path) => {
                const collapsed = new Set(run.collapsed)
                if (collapsed.has(path)) {
                  collapsed.delete(path)
                } else {
                  collapsed.add(path)
                }
                setRun({ ...run, collapsed })
              }}
              onMatchClick={(file, match) => {
                if (!scope.isCurrent()) {
                  setError(
                    t(
                      'ideStructural.workspaceChanged',
                      'The workspace connection changed. Run the search again.'
                    )
                  )
                  return
                }
                openingMatch.current = true
                onClose()
                openEditorSource(file.filePath, match.line, match.column, scope.workspace)
              }}
              replacement={
                pending
                  ? null
                  : {
                      pattern: run.form.pattern.trim(),
                      results,
                      owner: scope.owner,
                      structural: {
                        files: run.result.files,
                        language: run.form.language,
                        pairingRevision: scope.pairingRevision
                      }
                    }
              }
              onReplaceChanged={() => void search(run.form)}
              onFocusQuery={() => queryRef.current?.focus()}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
