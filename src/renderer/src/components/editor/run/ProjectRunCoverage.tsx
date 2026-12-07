import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { openEditorSource } from '@/lib/editor/file-operations/editor-source-location'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiNumberFormat } from '@/i18n/ui-intl-formatters'
import { resolveRuntimePath } from '../../../../../shared/file-access/cross-platform-path'
import {
  PROJECT_COVERAGE_PAGE_SIZE,
  type ProjectCoverageFile,
  type ProjectCoverageSummary
} from '../../../../../shared/rpc-contract/editor/openidea-coverage'
import type { ProjectRunClient } from './project-run-client'
import {
  setVisibleProjectCoverage,
  useProjectCoverage,
  visibleProjectCoverage
} from './project-coverage-state'

export function ProjectRunCoverage({
  client,
  handle,
  coverage
}: {
  client: ProjectRunClient
  handle: string
  coverage: ProjectCoverageSummary
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const percent = uiNumberFormat({ style: 'percent', maximumFractionDigits: 1 }, locale)
  const isVisible = useProjectCoverage(
    (state) => visibleProjectCoverage(client.workspace, state)?.handle === handle
  )
  const [offset, setOffset] = useState(0)
  const [files, setFiles] = useState<ProjectCoverageFile[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isVisible) {
      return
    }
    let active = true
    setFiles(undefined)
    void client.call({ kind: 'coverageFiles', handle, offset }).then(
      (reply) => {
        if (active && reply.kind === 'coverageFiles') {
          setFiles(reply.files)
        }
      },
      (reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      }
    )
    return () => {
      active = false
    }
  }, [client, handle, isVisible, offset])

  function toggle() {
    setError('')
    try {
      client.assertCurrent()
      setVisibleProjectCoverage(
        client.workspace,
        isVisible ? undefined : handle,
        !coverage.imported || coverage.imported.commit !== null
      )
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }

  async function openFile(file: ProjectCoverageFile) {
    try {
      let line = file.firstLine
      if (coverage.imported) {
        const source = coverage.imported.commit
          ? await client.call({ kind: 'coverageSource', handle, relativePath: file.relativePath })
          : null
        if (source?.kind !== 'coverageSource' || !source.source) {
          line = 1
        }
      }
      client.assertCurrent()
      openEditorSource(
        resolveRuntimePath(client.workspace.root, file.relativePath),
        line,
        1,
        client.workspace
      )
      client.finishNavigation()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }

  return (
    <section
      aria-label={t('projectCoverage.title', 'Coverage')}
      className="space-y-2 rounded-md border border-border p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-medium">
            {t('projectCoverage.summary', '{{percent}} line coverage', {
              percent: percent.format(coverage.covered / coverage.executable)
            })}
          </div>
          <div className="text-xs text-muted-foreground">
            {t('projectCoverage.count', '{{covered}} of {{total}} lines · {{runner}}', {
              covered: coverage.covered,
              total: coverage.executable,
              runner: coverage.runner
            })}
          </div>
        </div>
        <Button variant="outline" size="sm" aria-expanded={isVisible} onClick={toggle}>
          {isVisible
            ? t('projectCoverage.hide', 'Hide coverage')
            : t('projectCoverage.show', 'Show coverage')}
        </Button>
      </div>
      {coverage.imported && (
        <p className="text-xs text-muted-foreground">
          {coverage.imported.commit
            ? t('coverageImport.matched', 'Markers show on files matching commit {{commit}}.', {
                commit: coverage.imported.commit.slice(0, 12)
              })
            : t(
                'coverageImport.totalsOnly',
                'Imported totals. Add the report commit SHA to check source lines.'
              )}
        </p>
      )}
      {coverage.omitted && (
        <p className="text-xs text-muted-foreground">
          {t(
            'projectCoverage.omitted',
            'Totals cover the workspace files retained in this report. Some entries were omitted.'
          )}
        </p>
      )}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
      {isVisible && files && (
        <>
          <ul className="scrollbar-sleek max-h-52 overflow-y-auto rounded-md border border-border">
            {files.map((file) => (
              <li key={file.relativePath}>
                <Button
                  variant="ghost-inset"
                  size="sm"
                  className="w-full justify-between"
                  onClick={() => void openFile(file)}
                  title={file.relativePath}
                >
                  <span className="min-w-0 truncate font-mono text-xs">{file.relativePath}</span>
                  <span className="shrink-0 tabular-nums">
                    {percent.format(file.covered / file.executable)}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          {coverage.files > PROJECT_COVERAGE_PAGE_SIZE && (
            <div className="flex items-center justify-end gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={offset === 0}
                aria-label={t('projectCoverage.previous', 'Previous files')}
                onClick={() => setOffset((value) => value - PROJECT_COVERAGE_PAGE_SIZE)}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={offset + files.length >= coverage.files}
                aria-label={t('projectCoverage.next', 'Next files')}
                onClick={() => setOffset((value) => value + PROJECT_COVERAGE_PAGE_SIZE)}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
