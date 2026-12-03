import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  PROBLEMS_PAGE_SIZE,
  PROBLEM_SEVERITIES,
  type ProblemsPage,
  type WorkspaceProblem
} from '../../../../../shared/rpc-contract/editor/openidea-problems'

type Severity = WorkspaceProblem['severity']
export function ProblemResults({
  page,
  busy,
  offset,
  setOffset,
  severity,
  setSeverity,
  open
}: {
  page: ProblemsPage
  busy: boolean
  offset: number
  setOffset: (value: number) => void
  severity?: Severity
  setSeverity: (value?: Severity) => void
  open: (index: number) => void
}) {
  const t = useTranslate()
  const labels = {
    error: t('projectProblems.error', 'Error'),
    warning: t('projectProblems.warning', 'Warning'),
    info: t('projectProblems.info', 'Information'),
    hint: t('projectProblems.hint', 'Hint')
  }
  const status =
    page.state === 'cancelled'
      ? t('projectProblems.cancelled', 'Inspection cancelled')
      : page.state === 'cancelling'
        ? t('projectProblems.cancelling', 'Cancelling…')
        : page.state === 'running'
          ? t('projectProblems.progress', 'Inspecting files ({{done}}/{{total}})', {
              done: page.done,
              total: page.total
            })
          : page.state === 'error'
            ? t('projectProblems.failed', 'Inspection failed')
            : t('projectProblems.finished', 'Inspection finished')
  const { summary } = page
  return (
    <section className="flex min-w-0 flex-col gap-2 border-t border-border pt-3">
      <p role="status" className="text-sm">
        {status} ·{' '}
        {t('projectProblems.count', 'Problems found: {{count}}', { count: page.problems })}
      </p>
      {page.error && (
        <p role="alert" className="break-words text-sm text-destructive">
          {page.error}
        </p>
      )}
      {summary && (
        <p className="text-xs text-muted-foreground">
          {t(
            'projectProblems.coverage',
            'Files inspected: {{files}} · Skipped: {{skipped}} · Failed: {{failed}}',
            { files: summary.files, skipped: summary.skipped, failed: summary.failed }
          )}
        </p>
      )}
      {summary && !summary.files && !summary.cancelled && (
        <p className="text-sm">
          {t('projectProblems.noCoverage', 'No files were inspected by a language server.')}
        </p>
      )}
      {page.stored < page.problems && (
        <p className="text-xs text-muted-foreground">
          {t('projectProblems.limit', 'Available results: {{stored}} of {{total}}', {
            stored: page.stored,
            total: page.problems
          })}
        </p>
      )}
      {page.stored > 0 && (
        <>
          <Select
            value={severity ?? 'all'}
            onValueChange={(value) =>
              setSeverity(PROBLEM_SEVERITIES.find((level) => level === value))
            }
          >
            <SelectTrigger
              className="w-fit"
              aria-label={t('projectProblems.filter', 'Filter by severity')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('projectProblems.all', 'All severities')}</SelectItem>
              {Object.entries(labels).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {page.matching === 0 && (
            <p className="text-sm text-muted-foreground">
              {t('projectProblems.noMatch', 'No results with this severity.')}
            </p>
          )}
          <ul className="divide-y divide-border">
            {page.items.map((item) => (
              <li key={item.index}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto w-full justify-start whitespace-normal text-left"
                  disabled={busy}
                  onClick={() => open(item.index)}
                >
                  <span className="flex min-w-0 flex-col gap-1 py-2">
                    <span className="max-w-full break-words text-sm">
                      <strong>{labels[item.severity]}</strong> · {item.message}
                    </span>
                    <span className="max-w-full break-all font-mono text-xs text-muted-foreground">
                      {item.relativePath}:{item.line}:{item.column} {item.source} {item.code}
                    </span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          {page.matching > PROBLEMS_PAGE_SIZE && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="xs"
                variant="outline"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PROBLEMS_PAGE_SIZE))}
              >
                {t('projectProblems.previous', 'Previous page')}
              </Button>
              <span className="text-xs tabular-nums">
                {offset + 1}–{Math.min(page.matching, offset + PROBLEMS_PAGE_SIZE)} /{' '}
                {page.matching}
              </span>
              <Button
                size="xs"
                variant="outline"
                disabled={offset + PROBLEMS_PAGE_SIZE >= page.matching}
                onClick={() => setOffset(offset + PROBLEMS_PAGE_SIZE)}
              >
                {t('projectProblems.next', 'Next page')}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
