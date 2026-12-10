import { useTranslate } from '@/i18n/use-translate'
import type { PipelineShellFileEvidence } from '../../../../../shared/automations/pipeline-runtime'

export function PipelineShellFiles({
  evidence,
  commitSha
}: {
  evidence: PipelineShellFileEvidence
  commitSha?: string
}) {
  const t = useTranslate()
  if (evidence.state === 'unavailable') {
    return (
      <p className="mt-1 text-xs text-muted-foreground">
        {t(
          'automations.pipeline.shellFiles.unavailable',
          'File-open tracing was unavailable for this command.'
        )}
      </p>
    )
  }
  return (
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer text-muted-foreground">
        {t('automations.pipeline.shellFiles.title', 'File opens from this command')}
        {commitSha && (
          <code className="ms-2" title={commitSha}>
            {commitSha.slice(0, 12)}
          </code>
        )}
      </summary>
      <p className="mt-1 text-muted-foreground">
        {t(
          'automations.pipeline.shellFiles.scope',
          'Successful workspace file opens observed in the command and its child processes.'
        )}
      </p>
      {evidence.truncated && (
        <p className="text-muted-foreground">
          {t('automations.pipeline.shellFiles.partial', 'The captured list is partial.')}
        </p>
      )}
      <ul className="mt-1 grid max-h-40 gap-0.5 overflow-auto scrollbar-sleek">
        {evidence.opens.map(({ path, read, write }) => (
          <li key={JSON.stringify([path, read, write])} className="flex flex-wrap gap-x-2">
            <code className="wrap-break-word">{path}</code>
            <span className="text-muted-foreground">
              {read && write
                ? t('automations.pipeline.shellFiles.readWrite', 'Read and write')
                : write
                  ? t('automations.pipeline.shellFiles.write', 'Write')
                  : t('automations.pipeline.shellFiles.read', 'Read')}
            </span>
          </li>
        ))}
      </ul>
    </details>
  )
}
