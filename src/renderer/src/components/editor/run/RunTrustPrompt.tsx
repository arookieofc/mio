import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

export function RunTrustPrompt({
  root,
  busy,
  error,
  onTrust,
  onRefresh
}: {
  root: string
  busy: boolean
  error: string
  onTrust: () => void
  onRefresh: () => void
}) {
  const t = useTranslate()
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-sm">
        {t(
          'projectRun.trustDescription',
          'Trust this project to allow its run configurations to execute on the workspace host.'
        )}
      </p>
      <code className="break-all text-xs">{root}</code>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={onTrust}>
          {t('projectRun.trust', 'Trust this project')}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={onRefresh}>
          {t('projectRun.refresh', 'Refresh configurations')}
        </Button>
      </div>
    </div>
  )
}
