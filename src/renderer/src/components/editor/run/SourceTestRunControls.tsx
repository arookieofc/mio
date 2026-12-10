import { useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import type { OpenIdeaSourceTest } from '../../../../../shared/rpc-contract/editor/openidea-run'
import { javascriptSourceTestLanguage } from '../../../../../shared/editor/javascript-source-test-targets'
import { ProjectRunResult } from './ProjectRunResult'
import { RunTrustPrompt } from './RunTrustPrompt'
import type { ProjectRunClient } from './project-run-client'

export type SourceTestLaunch = { test: OpenIdeaSourceTest; handle: string }
type Result = { kind: 'restricted'; root: string } | { kind: 'run' }
type RunState = Result | { kind: 'loading' } | { kind: 'error'; message: string }

async function startSourceTest(
  client: ProjectRunClient,
  launch: SourceTestLaunch
): Promise<Result> {
  const catalog = await client.call({ kind: 'catalog' })
  if (catalog.kind === 'restricted') {
    return catalog
  }
  if (
    catalog.kind !== 'catalog' ||
    catalog.sourceTestProtocol !== 1 ||
    (javascriptSourceTestLanguage(launch.test.relativePath) &&
      catalog.javascriptSourceTestProtocol !== 1)
  ) {
    throw new Error(
      translate(
        'projectRun.sourceTest.updateHost',
        'Update the workspace runtime to run tests from source.'
      )
    )
  }
  const { handle, test } = launch
  try {
    const accepted = await client.call({ kind: 'startTest', handle, test })
    if (accepted.kind !== 'run') {
      throw new Error(
        translate('projectRun.sourceTest.notStarted', 'The selected test did not start.')
      )
    }
  } catch (error) {
    const existing = await client.call({ kind: 'read', handle, offset: 0 }).catch(() => null)
    if (existing?.kind !== 'run') {
      throw error
    }
  }
  return { kind: 'run' }
}

export function SourceTestRunControls({
  client,
  launch
}: {
  client: ProjectRunClient
  launch: SourceTestLaunch
}) {
  const t = useTranslate()
  const { handle, test } = launch
  const [revision, refresh] = useState(0)
  const [state, setState] = useState<RunState>({ kind: 'loading' })
  const [trustError, setTrustError] = useState('')
  const [trusting, setTrusting] = useState(false)

  useEffect(() => {
    let active = true
    void startSourceTest(client, { handle, test })
      .then((result) => {
        if (active) {
          setState(result)
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            kind: 'error',
            message: error instanceof Error ? error.message : String(error)
          })
        }
      })
    return () => {
      active = false
    }
  }, [client, handle, test, revision])

  const retry = (): void => {
    setTrustError('')
    setState({ kind: 'loading' })
    refresh((value) => value + 1)
  }

  if (state.kind === 'restricted') {
    const trust = (): void => {
      setTrusting(true)
      setTrustError('')
      void client
        .trust(state.root)
        .then(retry)
        .catch((error: unknown) => {
          setTrustError(error instanceof Error ? error.message : String(error))
        })
        .finally(() => setTrusting(false))
    }
    return (
      <RunTrustPrompt
        root={state.root}
        busy={trusting}
        error={trustError}
        onTrust={trust}
        onRefresh={retry}
      />
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        {state.kind !== 'run' && <p className="break-all text-sm font-medium">{test.name}</p>}
        <p className="break-all text-xs text-muted-foreground">
          {test.relativePath}:{test.line}
        </p>
      </div>
      {state.kind === 'loading' && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('projectRun.sourceTest.starting', 'Starting test…')}
        </p>
      )}
      {state.kind === 'error' && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="break-words text-sm text-destructive">
            {state.message}
          </p>
          <Button size="sm" onClick={retry}>
            <Play aria-hidden="true" />
            {t('projectRun.retry', 'Retry')}
          </Button>
        </div>
      )}
      {state.kind === 'run' && <ProjectRunResult key={handle} handle={handle} client={client} />}
    </div>
  )
}
