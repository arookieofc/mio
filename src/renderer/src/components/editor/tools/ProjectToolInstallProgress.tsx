import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { ToolInstall } from '../../../../../shared/rpc-contract/editor/openidea-tools'

export function ProjectToolInstallProgress({
  job,
  busy,
  cancel
}: {
  job: ToolInstall
  busy: boolean
  cancel: () => Promise<void>
}) {
  const t = useTranslate()
  const working = job.state === 'installing' || job.state === 'cancelling'
  const statuses = {
    activating: t('ideTools.activating', 'Starting language server…'),
    activationFailed: t(
      'ideTools.activationFailed',
      'Installed, but the language server could not start'
    ),
    installed: t('ideTools.installed', 'Installed'),
    installing: t('ideTools.installing', 'Installing…'),
    cancelling: t('ideTools.cancelling', 'Cancelling…'),
    cancelled: t('ideTools.cancelled', 'Cancelled'),
    failed: t('ideTools.failed', 'Installation failed')
  }
  return (
    <div className="flex items-start justify-between gap-2 rounded-md bg-muted p-2">
      <div className="min-w-0">
        <p role="status" className="text-sm font-medium">
          {job.name} · {statuses[job.state]}
        </p>
        {job.message && (working || job.state === 'failed' || job.state === 'activationFailed') && (
          <p className="break-words text-xs text-muted-foreground">{job.message}</p>
        )}
        {working && job.fraction !== null && (
          <progress aria-label={statuses.installing} max={1} value={job.fraction} />
        )}
      </div>
      {working && (
        <Button
          variant="outline"
          size="xs"
          disabled={busy || job.state === 'cancelling'}
          onClick={() => void cancel()}
        >
          {t('ideTools.cancel', 'Cancel installation')}
        </Button>
      )}
    </div>
  )
}
