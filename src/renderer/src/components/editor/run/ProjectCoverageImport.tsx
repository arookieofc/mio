import { runWithFinally } from '@/lib/run-with-finally'
import { useId, useRef, useState } from 'react'
import { FileUp } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import type { ProjectRunClient } from './project-run-client'

export function ProjectCoverageImport({
  client,
  onImported
}: {
  client: ProjectRunClient
  onImported: (handle: string) => void
}) {
  const t = useTranslate()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [relativePath, setRelativePath] = useState('')
  const [sourcePrefix, setSourcePrefix] = useState('')
  const [commit, setCommit] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const starting = useRef(false)

  async function importReport() {
    if (starting.current || !relativePath.trim()) {
      return
    }
    starting.current = true
    setBusy(true)
    setError('')
    const handle = createNonSecureContextUuid()
    await runWithFinally(
      async () => {
        try {
          const result = await client
            .call({
              kind: 'importCoverage',
              handle,
              report: {
                relativePath: relativePath.trim(),
                sourcePrefix: sourcePrefix.trim() || undefined,
                commit: commit.trim() || undefined
              }
            })
            .catch(async (reason: unknown) => {
              const recovered = await client
                .call({ kind: 'read', handle, offset: 0 })
                .catch(() => null)
              if (recovered?.kind === 'run' && recovered.run.importedCoverage) {
                return recovered
              }
              throw reason
            })
          if (result.kind === 'run' && result.run.importedCoverage) {
            onImported(handle)
            setOpen(false)
          }
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      },
      () => {
        starting.current = false
        setBusy(false)
      }
    )
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <FileUp aria-hidden="true" />
        {t('coverageImport.title', 'Import coverage report')}
      </Button>
      {open && (
        <form
          id={id}
          className="w-full space-y-3 rounded-md border border-border p-3"
          onSubmit={(event) => {
            event.preventDefault()
            void importReport()
          }}
        >
          <fieldset disabled={busy} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor={`${id}-file`}>
                {t('coverageImport.file', 'Report path in workspace')}
              </Label>
              <Input
                id={`${id}-file`}
                required
                autoFocus
                value={relativePath}
                maxLength={4096}
                variant="code"
                placeholder={t('coverageImport.pathExample', 'Example {{path}}', {
                  path: 'coverage/lcov.info'
                })}
                onChange={(event) => setRelativePath(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {t('coverageImport.formats', 'LCOV and Go cover profiles are supported.')}
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-prefix`}>
                {t('coverageImport.prefix', 'Source prefix in report (optional)')}
              </Label>
              <Input
                id={`${id}-prefix`}
                value={sourcePrefix}
                maxLength={4096}
                variant="code"
                onChange={(event) => setSourcePrefix(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {t(
                  'coverageImport.prefixHelp',
                  'Use the original checkout path if the CI runner recorded absolute paths.'
                )}
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-sha`}>
                {t('coverageImport.sha', 'Report commit SHA (optional)')}
              </Label>
              <Input
                id={`${id}-sha`}
                value={commit}
                maxLength={64}
                pattern="[A-Fa-f0-9]{40}|[A-Fa-f0-9]{64}"
                variant="code"
                onChange={(event) => setCommit(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {t(
                  'coverageImport.shaHelp',
                  'Enter the full commit SHA from CI to show coverage beside matching source.'
                )}
              </p>
            </div>
          </fieldset>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={busy || !relativePath.trim()}>
              {t('coverageImport.submit', 'Import report')}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
