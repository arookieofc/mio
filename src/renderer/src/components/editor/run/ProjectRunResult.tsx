import { useEffect, useRef, useState } from 'react'
import { openWorkspaceEditorDialog } from '../workspace-editor-actions'
import { RotateCw, Square } from 'lucide-react'
import { uiNumberFormat } from '@/i18n/ui-intl-formatters'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { openEditorSource } from '@/lib/editor/file-operations/editor-source-location'
import { resolveRuntimePath } from '../../../../../shared/file-access/cross-platform-path'
import type { ProjectRunSnapshot } from '../../../../../shared/rpc-contract/editor/openidea-run'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { ProjectRunCoverage } from './ProjectRunCoverage'
import type { ProjectRunClient } from './project-run-client'

const MILLISECONDS: Intl.NumberFormatOptions = {
  style: 'unit',
  unit: 'millisecond',
  maximumFractionDigits: 0
}

type RerunRequest = { previousHandle: string; handle: string }

async function requestFailedRerun(client: ProjectRunClient, request: RerunRequest) {
  const accepted = await client
    .call({ kind: 'rerunFailed', ...request })
    .catch(async (reason: unknown) => {
      const existing = await client
        .call({ kind: 'read', handle: request.handle, offset: 0 })
        .catch(() => null)
      if (existing?.kind === 'run') {
        return existing
      }
      throw reason
    })
  return accepted.kind === 'run' && accepted.run.handle === request.handle ? accepted.run : null
}

export function ProjectRunResult({
  handle,
  client,
  onRunStart
}: {
  handle: string
  client: ProjectRunClient
  onRunStart?: (handle: string) => void
}) {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [offset, setOffset] = useState(0)
  const [run, setRun] = useState<ProjectRunSnapshot>()
  const [error, setError] = useState('')
  const [revision, refresh] = useState(0)
  const [followUp, setFollowUp] = useState<string>()
  const [rerunning, setRerunning] = useState(false)
  const rerunRequest = useRef<RerunRequest | null>(null)
  const activeHandle = followUp ?? handle
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    let known: string | undefined
    async function read() {
      try {
        const reply = await client.call({
          kind: 'read',
          handle: activeHandle,
          offset,
          revision: known
        })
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
  }, [client, activeHandle, offset, revision])
  async function rerunFailed() {
    if (rerunning) {
      return
    }
    const request =
      rerunRequest.current?.previousHandle === activeHandle
        ? rerunRequest.current
        : { previousHandle: activeHandle, handle: createNonSecureContextUuid() }
    rerunRequest.current = request
    setRerunning(true)
    setError('')
    try {
      const accepted = await requestFailedRerun(client, request)
      if (accepted) {
        rerunRequest.current = null
        setOffset(0)
        setFollowUp(request.handle)
        setRun(accepted)
        onRunStart?.(request.handle)
      } else {
        setError(t('projectRun.rerunFailedUnavailable', 'The failed tests did not start.'))
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
    setRerunning(false)
  }
  async function stop() {
    setError('')
    try {
      await client.call({ kind: 'stop', handle: activeHandle })
      refresh((v) => v + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }
  async function source(index: number) {
    setError('')
    try {
      const reply = await client.call({ kind: 'source', handle: activeHandle, index })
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
      client.finishNavigation()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }
  const status = {
    starting: t('projectRun.starting', 'Starting…'),
    running: t('projectRun.running', 'Running'),
    stopping: t('projectRun.stopping', 'Stopping…'),
    collecting: run?.importedCoverage
      ? t('coverageImport.reading', 'Reading coverage report…')
      : t('projectRun.collecting', 'Reading test reports…'),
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
                openWorkspaceEditorDialog(
                  'project-problems',
                  client.workspace.worktreeId,
                  client.hostId,
                  activeHandle
                )
              }}
            >
              {t('projectProblems.buildCount', 'Build problems: {{count}}', {
                count: run.taskProblemCount ?? 0
              })}
            </Button>
          )}
          {run.coverage && (
            <ProjectRunCoverage
              key={run.handle}
              client={client}
              handle={run.handle}
              coverage={run.coverage}
            />
          )}
          {run.coverageError && (
            <p className="text-xs text-muted-foreground" role="status">
              {t('projectCoverage.unavailable', 'Coverage report unavailable.')} {run.coverageError}
            </p>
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  {t('projectRun.tests', 'Tests ({{total}}) · Failed ({{failed}})', {
                    total: run.total,
                    failed: run.failed
                  })}
                </p>
                {run.canRerunFailed && run.handle === activeHandle && (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={rerunning}
                    onClick={() => void rerunFailed()}
                  >
                    <RotateCw aria-hidden="true" />
                    {t('projectRun.rerunFailures', 'Rerun Failed Tests')}
                  </Button>
                )}
              </div>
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
                      {(test.hasSource || test.detail) && (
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
