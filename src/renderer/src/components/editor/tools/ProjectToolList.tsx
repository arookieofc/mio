import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import type {
  ProjectTool,
  ToolInstall
} from '../../../../../shared/rpc-contract/editor/openidea-tools'

export function ProjectToolList({
  tools,
  initialKind,
  language,
  toolName,
  job,
  busy,
  install,
  cancel
}: {
  tools: ProjectTool[]
  initialKind: ProjectTool['kind']
  language: string
  toolName: string
  job?: ToolInstall
  busy: boolean
  install: (tool: ProjectTool) => Promise<void>
  cancel: () => Promise<void>
}) {
  const t = useTranslate()
  const [kind, setKind] = useState(initialKind)
  const [query, setQuery] = useState(toolName)
  const working = job?.state === 'installing' || job?.state === 'cancelling'
  const statuses = {
    activating: t('ideTools.activating', 'Starting language server…'),
    activationFailed: t(
      'ideTools.activationFailed',
      'Installed, but the language server could not start'
    ),
    installed: t('ideTools.installed', 'Installed'),
    onPath: t('ideTools.onPath', 'On PATH'),
    custom: t('ideTools.custom', 'Configured'),
    missing: t('ideTools.missing', 'Missing'),
    installing: t('ideTools.installing', 'Installing…'),
    cancelling: t('ideTools.cancelling', 'Cancelling…'),
    cancelled: t('ideTools.cancelled', 'Cancelled'),
    failed: t('ideTools.failed', 'Installation failed')
  }
  const filtered = tools
    .filter(
      (tool) =>
        tool.kind === kind &&
        [tool.name, tool.displayName, ...tool.languages]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase())
    )
    .sort(
      (a, b) =>
        Number(b.languages.some((l) => l.toLowerCase() === language.toLowerCase())) -
        Number(a.languages.some((l) => l.toLowerCase() === language.toLowerCase()))
    )
  return (
    <>
      <Tabs
        value={kind}
        onValueChange={(value) => setKind(value === 'debugger' ? 'debugger' : 'languageServer')}
      >
        <TabsList aria-label={t('ideTools.title', 'Workspace IDE tools')}>
          <TabsTrigger value="languageServer">
            {t('ideTools.servers', 'Language servers')}
          </TabsTrigger>
          <TabsTrigger value="debugger">{t('ideTools.debuggers', 'Debug adapters')}</TabsTrigger>
        </TabsList>
      </Tabs>
      <Input
        type="search"
        aria-label={t('ideTools.search', 'Find a tool or language')}
        placeholder={t('ideTools.search', 'Find a tool or language')}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {job && (
        <div className="flex items-start justify-between gap-2 rounded-md bg-muted p-2">
          <div className="min-w-0">
            <p role="status" className="text-sm font-medium">
              {job.name} · {statuses[job.state]}
            </p>
            {job.message &&
              (working || job.state === 'failed' || job.state === 'activationFailed') && (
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
      )}
      <ul className="scrollbar-editor max-h-72 min-h-0 overflow-auto divide-y divide-border">
        {filtered.map((tool) => (
          <li key={tool.name} className="flex items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">{tool.displayName}</p>
              <p className="text-xs text-muted-foreground">
                {tool.name} · {statuses[tool.status]} {tool.version}
              </p>
              {(tool.path || tool.reason) && (
                <p className="break-all text-xs text-muted-foreground">
                  {tool.path || tool.reason}
                </p>
              )}
            </div>
            {tool.canInstall && tool.status === 'missing' && (
              <Button
                variant="outline"
                size="xs"
                disabled={busy || working || job?.state === 'activating'}
                aria-label={t('ideTools.installNamed', 'Install {{name}}', { name: tool.name })}
                onClick={() => void install(tool)}
              >
                {t('ideTools.install', 'Install')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!filtered.length && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('ideTools.none', 'No matching tools.')}
        </p>
      )}
    </>
  )
}
