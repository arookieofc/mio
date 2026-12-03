import { useEffect, useState } from 'react'
import { openWorkspaceEditorDialog } from '../workspace-editor-actions'
import { parseExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { Square } from 'lucide-react'
import { uiNumberFormat } from '@/i18n/ui-intl-formatters'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store'
import { openEditorSource } from '@/lib/editor/file-operations/editor-source-location'
import { resolveRuntimePath } from '../../../../../shared/file-access/cross-platform-path'
import type { ProjectRunSnapshot } from '../../../../../shared/rpc-contract/editor/openidea-run'
import type { ProjectRunClient } from './project-run-client'

const MILLISECONDS: Intl.NumberFormatOptions = {
  style: 'unit',
  unit: 'millisecond',
  maximumFractionDigits: 0
}

export function ProjectRunResult({ handle, client }: { handle: string; client: ProjectRunClient }) {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [offset, setOffset] = useState(0)
  const [run, setRun] = useState<ProjectRunSnapshot>()
  const [error, setError] = useState('')
  const [revision, refresh] = useState(0)
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    let known: string | undefined
    async function read() {
      try {
        const reply = await client.call({ kind: 'read', handle, offset, revision: known })
        if (!active) {
          return
        }
        if (reply.kind === 'run') {
          setRun(reply.run)
          known = reply.run.revision
          if (['finished', 'stopped', 'error'].includes(reply.run.state)) {
            return
          }
        }
        timer = setTimeout(() => void read(), 700)
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      }
    }
    void read()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [client, handle, offset, revision])
  async function stop() {
    setError('')
    try {
      await client.call({ kind: 'stop', handle })
      refresh((v) => v + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }
  async function source(index: number) {
    setError('')
    try {
      const reply = await client.call({ kind: 'source', handle, index })
      if (reply.kind !== 'source' || !reply.location) {
        setError(t('projectRun.noSource', 'The report has no source location in this workspace.'))
        return
      }
      const loc = reply.location
      client.assertCurrent()
      openEditorSource(
        resolveRuntimePath(client.workspace.root, loc.relativePath),
        loc.line,
        loc.column,
        client.workspace
      )
      useAppStore.getState().closeModal()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }
  const status = {
    starting: t('projectRun.starting', 'Starting…'),
    running: t('projectRun.running', 'Running'),
    stopping: t('projectRun.stopping', 'Stopping…'),
    collecting: t('projectRun.collecting', 'Reading test reports…'),
    finished: t('projectRun.finished', 'Finished'),
    stopped: t('projectRun.stopped', 'Stopped'),
    error: t('projectRun.error', 'Run error')
  }
  return (
    <section className="flex min-w-0 flex-col gap-2 border-t border-border pt-3">
      {error && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          {error}
          <Button
            variant="outline"
            size="xs"
            onClick={() => {
              setError('')
              refresh((v) => v + 1)
            }}
          >
            {t('projectRun.retry', 'Retry')}
          </Button>
        </div>
      )}
      {run && (
        <>
          <div className="flex min-w-0 items-center gap-2">
            <strong className="truncate text-sm">{run.name}</strong>
            <span role="status" className="text-xs text-muted-foreground">
              {status[run.state]}
              {run.exitCode !== null &&
                ` · ${t('projectRun.exit', 'Exit {{code}}', { code: run.exitCode })}`}
            </span>
            {['starting', 'running', 'stopping'].includes(run.state) && (
              <Button
                size="xs"
                variant="outline"
                disabled={run.state === 'stopping'}
                onClick={() => void stop()}
              >
                <Square />
                {t('projectRun.stop', 'Stop')}
              </Button>
            )}
          </div>
          {Boolean(run.taskProblemCount) && (
            <Button
              size="xs"
              variant="outline"
              className="self-start"
              onClick={() => {
                client.assertCurrent()
                const hostId = useAppStore.getState().modalData.hostId
                const host = typeof hostId === 'string' ? parseExecutionHostId(hostId) : null
                if (host) {
                  openWorkspaceEditorDialog(
                    'project-problems',
                    client.workspace.worktreeId,
                    host.id,
                    handle
                  )
                }
              }}
            >
              {t('projectProblems.buildCount', 'Build problems: {{count}}', {
                count: run.taskProblemCount ?? 0
              })}
            </Button>
          )}
          {run.error && (
            <p role="alert" className="text-sm text-destructive">
              {run.error}
            </p>
          )}
          {run.omitted && (
            <span className="text-xs text-muted-foreground">
              {t('projectRun.outputTail', 'Showing the latest output.')}
            </span>
          )}
          {run.output && (
            <pre
              aria-label={t('projectRun.output', 'Run output')}
              className="scrollbar-editor max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 font-mono text-xs text-foreground"
            >
              {run.output}
            </pre>
          )}
          {run.total > 0 && (
            <>
              <p className="text-sm font-medium">
                {t('projectRun.tests', 'Tests ({{total}}) · Failed ({{failed}})', {
                  total: run.total,
                  failed: run.failed
                })}
              </p>
              <ul className="scrollbar-sleek max-h-56 overflow-y-auto">
                {run.tests.map((test) => (
                  <li key={test.index} className="border-t border-border py-1">
                    <details>
                      <summary className="cursor-pointer break-words text-sm">
                        {test.name}{' '}
                        <span
                          className={
                            test.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'
                          }
                        >
                          {test.status === 'passed'
                            ? t('projectRun.passed', 'Passed')
                            : test.status === 'failed'
                              ? t('projectRun.failed', 'Failed')
                              : t('projectRun.skipped', 'Skipped')}
                        </span>
                      </summary>
                      <p className="text-xs text-muted-foreground">
                        {test.className}
                        {test.durationMs !== null &&
                          ` · ${uiNumberFormat(MILLISECONDS, intlLocale).format(test.durationMs)}`}
                      </p>
                      {test.detail && (
                        <pre className="whitespace-pre-wrap break-words font-mono text-xs">
                          {test.detail}
                        </pre>
                      )}
                      {test.detail && (
                        <Button variant="outline" size="xs" onClick={() => void source(test.index)}>
                          {t('projectRun.openSource', 'Open source')}
                        </Button>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
              {run.total > run.tests.length && (
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={!run.offset}
                    onClick={() => setOffset(Math.max(0, run.offset - 25))}
                  >
                    {t('projectRun.previous', 'Previous')}
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={run.offset + run.tests.length >= run.total}
                    onClick={() => setOffset(run.offset + run.tests.length)}
                  >
                    {t('projectRun.next', 'Next')}
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
