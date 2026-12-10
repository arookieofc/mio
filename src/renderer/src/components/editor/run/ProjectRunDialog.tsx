import type { WorkspacePanelRequest } from '../workspace-panel/workspace-panel-state'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChartNoAxesColumn, Play, RefreshCw } from 'lucide-react'
import { useAppStore } from '@/store'
import { SecuritySurface } from '@/components/ui/security-surface'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '@/components/ui/dialog'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import {
  OpenIdeaSourceTest,
  type OpenIdeaRunResult
} from '../../../../../shared/rpc-contract/editor/openidea-run'
import { projectRunClient, type ProjectRunClient } from './project-run-client'
import { SourceTestRunControls, type SourceTestLaunch } from './SourceTestRunControls'
import { RunTrustPrompt } from './RunTrustPrompt'
import { ProjectCoverageImport } from './ProjectCoverageImport'
import { ProjectRunResult } from './ProjectRunResult'

export default function ProjectRunDialog() {
  const t = useTranslate()
  const close = useAppStore((s) => s.closeModal)
  const data = useAppStore((s) => s.modalData)
  const host = typeof data.hostId === 'string' ? parseExecutionHostId(data.hostId) : null
  const sourceTest = useMemo(() => {
    const parsed = OpenIdeaSourceTest.safeParse(data.sourceTest)
    return parsed.success && typeof data.sourceTestHandle === 'string'
      ? { test: parsed.data, handle: data.sourceTestHandle }
      : undefined
  }, [data.sourceTest, data.sourceTestHandle])
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
    >
      <DialogContent surface="security" size="list" showCloseButton phoneSheet scrollable>
        <DialogHeader>
          <DialogTitle>{t('projectRun.title', 'Run and Test')}</DialogTitle>
          <DialogDescription>
            {t('projectRun.description', 'Run a configuration on the workspace host.')}
          </DialogDescription>
        </DialogHeader>
        {host && typeof data.worktreeId === 'string' && (
          <RunWorkspace
            key={JSON.stringify([host.id, data.worktreeId, sourceTest?.handle])}
            host={host.id}
            worktreeId={data.worktreeId}
            sourceTest={sourceTest}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

export function RunWorkspace({
  host,
  worktreeId,
  sourceTest,
  panel
}: {
  host: ExecutionHostId
  worktreeId: string
  sourceTest?: SourceTestLaunch
  panel?: WorkspacePanelRequest
}) {
  const t = useTranslate()
  const [client] = useState(() => projectRunClient(worktreeId, host, panel))
  if (client) {
    return sourceTest ? (
      <SourceTestRunControls client={client} launch={sourceTest} />
    ) : (
      <RunControls client={client} />
    )
  }
  return (
    <p role="alert" className="text-sm text-muted-foreground">
      {t(
        'projectRun.hostUnavailable',
        'Connect a Mio runtime on this workspace host to run configurations.'
      )}
    </p>
  )
}

function RunControls({ client }: { client: ProjectRunClient }) {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [catalog, setCatalog] = useState<Extract<OpenIdeaRunResult, { kind: 'catalog' }>>()
  const [revision, refresh] = useState(0)
  const [restricted, setRestricted] = useState('')
  const [selected, setSelected] = useState('')
  const [selectedRun, setSelectedRun] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const starting = useRef(false)
  useEffect(() => {
    let active = true
    void client
      .call({ kind: 'catalog' })
      .then((reply) => {
        if (!active) {
          return
        }
        if (reply.kind === 'catalog') {
          setRestricted('')
          setCatalog(reply)
        }
        if (reply.kind === 'restricted') {
          setRestricted(reply.root)
          setCatalog(
            reply.coverageImportProtocol === 1
              ? {
                  kind: 'catalog',
                  configs: [],
                  runs: reply.coverageReports ?? [],
                  coverageImportProtocol: 1
                }
              : undefined
          )
        }
      })
      .catch((reason) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      })
    return () => {
      active = false
    }
  }, [client, revision])
  const config = catalog?.configs.find((c) => c.id === selected) ?? catalog?.configs[0]
  const selectedHandle =
    !restricted || catalog?.runs.some(({ handle }) => handle === selectedRun) ? selectedRun : ''
  const handle = selectedHandle || catalog?.runs[0]?.handle
  async function start(withCoverage = false) {
    if (!config || starting.current) {
      return
    }
    starting.current = true
    setBusy(true)
    setError('')
    const id = createNonSecureContextUuid()
    try {
      await client.call({
        kind: withCoverage ? 'startCoverage' : 'start',
        handle: id,
        configId: config.id,
        revision: config.revision
      })
      setSelectedRun(id)
      refresh((value) => value + 1)
    } catch (reason) {
      // Recover an accepted launch by its handle if the start reply was lost.
      const recovered = await client.call({ kind: 'read', handle: id, offset: 0 }).catch(() => null)
      if (recovered?.kind === 'run') {
        setSelectedRun(id)
        refresh((value) => value + 1)
      } else {
        setError(reason instanceof Error ? reason.message : String(reason))
      }
    }
    starting.current = false
    setBusy(false)
  }
  function selectImportedReport(handle: string) {
    setSelectedRun(handle)
    refresh((value) => value + 1)
  }
  const importReport =
    catalog?.coverageImportProtocol === 1 ? (
      <ProjectCoverageImport client={client} onImported={selectImportedReport} />
    ) : null
  async function trust() {
    setBusy(true)
    setError('')
    try {
      await client.trust(restricted)
      refresh((v) => v + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
    setBusy(false)
  }
  const historyPicker =
    catalog && catalog.runs.length > 1 ? (
      <Select value={handle} onValueChange={setSelectedRun}>
        <SelectTrigger aria-label={t('projectRun.recent', 'Recent runs')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {catalog.runs.map((run) => (
            <SelectItem key={run.handle} value={run.handle}>
              {run.name} · {new Date(run.startedAt).toLocaleTimeString(intlLocale)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : null
  if (restricted) {
    return (
      <div className="space-y-3">
        <SecuritySurface>
          <RunTrustPrompt
            root={restricted}
            busy={busy}
            error={error}
            onTrust={() => void trust()}
            onRefresh={() => {
              setError('')
              refresh((value) => value + 1)
            }}
          />
        </SecuritySurface>
        {importReport}
        {historyPicker}
        {handle && <ProjectRunResult key={handle} handle={handle} client={client} />}
      </div>
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={config?.id ?? ''}
          onValueChange={setSelected}
          disabled={!catalog?.configs.length || busy}
        >
          <SelectTrigger
            className="min-w-0 flex-1"
            aria-label={t('projectRun.configuration', 'Run configuration')}
          >
            <SelectValue placeholder={t('projectRun.configuration', 'Run configuration')} />
          </SelectTrigger>
          <SelectContent>
            {catalog?.configs.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" disabled={!config || busy} onClick={() => void start()}>
          <Play aria-hidden="true" />
          {t('projectRun.run', 'Run')}
        </Button>
        {catalog?.coverageProtocol === 1 && config?.canCollectCoverage && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void start(true)}>
            <ChartNoAxesColumn aria-hidden="true" />
            {t('projectCoverage.run', 'Run with coverage')}
          </Button>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t('projectRun.refresh', 'Refresh configurations')}
          onClick={() => {
            setError('')
            refresh((v) => v + 1)
          }}
        >
          <RefreshCw />
        </Button>
      </div>
      {importReport}
      {!catalog && !error && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('projectRun.discovering', 'Finding configurations…')}
        </p>
      )}
      {catalog && !catalog.configs.length && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('projectRun.noConfigs', 'No run configurations were found in this project.')}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {historyPicker}
      {handle && (
        <ProjectRunResult
          key={handle}
          handle={handle}
          client={client}
          onRunStart={(runHandle) => {
            setSelectedRun(runHandle)
            refresh((value) => value + 1)
          }}
        />
      )}
    </div>
  )
}
