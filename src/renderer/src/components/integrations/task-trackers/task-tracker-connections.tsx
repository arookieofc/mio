import { useState } from 'react'
import { AlertCircle, CheckCircle2, LoaderCircle, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { taskProviderErrorMessage } from '@/lib/work-items/task-provider-error-copy'
import type { ProviderHostScope } from '../../provider-accounts/provider-account-scope'
import { ProviderHostScopeControl } from '../../provider-accounts/ProviderHostScopeControl'
import { useIntegrationSubordinateRowClass } from '../presentation/integration-card-presentation'

type VerificationResult = { state: 'ok' | 'error'; error?: string }

type ConnectionTestResult =
  | { ok: true; viewer: unknown }
  | { ok: false; error: string; errorCode?: string }

export function useTaskTrackerConnectionTests(
  testConnection: (id: string) => Promise<ConnectionTestResult>
) {
  const mountedRef = useMountedRef()
  const [testingId, setTestingId] = useState<string | null>(null)
  const [testResultById, setTestResultById] = useState<Record<string, VerificationResult>>({})

  const resetTestResults = (): void => {
    if (mountedRef.current) {
      setTestResultById({})
    }
  }

  const handleTest = async (id: string): Promise<void> => {
    setTestingId(id)
    setTestResultById((previous) => {
      const next = { ...previous }
      delete next[id]
      return next
    })
    const result = await testConnection(id)
    if (!mountedRef.current) {
      return
    }
    setTestResultById((previous) => ({
      ...previous,
      [id]: result.ok
        ? { state: 'ok' }
        : { state: 'error', error: taskProviderErrorMessage(result) }
    }))
    setTestingId(null)
  }

  return { testingId, testResultById, resetTestResults, handleTest }
}

export function TaskTrackerAccountScopeRow({
  scope,
  followsHostPicker = false
}: {
  scope: ProviderHostScope
  followsHostPicker?: boolean
}) {
  const t = useTranslate()
  const subordinateRowClass = useIntegrationSubordinateRowClass('text-xs')

  return (
    <ProviderHostScopeControl
      labelPrefix={t(
        'auto.components.settings.task.tracker.integration.cards.account_scope_prefix',
        'Account scope'
      )}
      scope={scope}
      followsHostPicker={followsHostPicker}
      className={subordinateRowClass}
    />
  )
}

export function TaskTrackerConnectionList(props: {
  connections: readonly { id: string; title: string; subtitle: string }[]
  testingId: string | null
  testResultById: Record<string, VerificationResult>
  footer: string
  actionsDisabled?: boolean
  onTest: (id: string) => Promise<void>
  onDisconnect: (id: string) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const subordinateRowClass = useIntegrationSubordinateRowClass('flex items-center gap-3')

  return (
    <div className="space-y-2">
      {props.connections.map((connection) => {
        const testResult = props.testResultById[connection.id]
        const testing = props.testingId === connection.id
        return (
          <div key={connection.id} className={subordinateRowClass}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{connection.title}</p>
              <p className="truncate text-xs text-muted-foreground">{connection.subtitle}</p>
            </div>
            {testResult?.state === 'ok' ? (
              <span className="flex shrink-0 items-center gap-1 text-xs text-status-success">
                <CheckCircle2 className="size-3.5" />
                {t(
                  'auto.components.settings.task.tracker.integration.cards.a2c0015fb8',
                  'Verified'
                )}
              </span>
            ) : null}
            {testResult?.state === 'error' ? (
              <span className="flex min-w-0 max-w-[220px] shrink items-center gap-1 truncate text-xs text-destructive">
                <AlertCircle className="size-3.5 shrink-0" />
                <span className="truncate">{testResult.error}</span>
              </span>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void props.onTest(connection.id)}
              disabled={testing || props.actionsDisabled}
            >
              {testing ? (
                <>
                  <LoaderCircle className="size-3.5 mr-1.5 animate-spin" />
                  {t(
                    'auto.components.settings.task.tracker.integration.cards.3e7c10d286',
                    'Testing...'
                  )}
                </>
              ) : (
                t('auto.components.settings.task.tracker.integration.cards.c24e56c532', 'Test')
              )}
            </Button>
            <button
              disabled={props.actionsDisabled}
              onClick={() => void props.onDisconnect(connection.id)}
              aria-label={t(
                'auto.components.settings.task.tracker.integration.cards.dd3529015d',
                'Disconnect {{value0}}',
                { value0: connection.title }
              )}
              className="rounded-md p-1 text-muted-foreground/50 transition-colors hover:text-destructive disabled:pointer-events-none disabled:opacity-40"
            >
              <Unlink className="size-3.5" />
            </button>
          </div>
        )
      })}
      <p className="text-[11px] text-muted-foreground/70">{props.footer}</p>
    </div>
  )
}
