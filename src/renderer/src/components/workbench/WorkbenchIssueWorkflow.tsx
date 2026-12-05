import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import type { Automation } from '../../../../shared/automations/automation-definition'
import { githubWorkflowIssueFromUrl } from '../../../../shared/automations/github-workflow-gate'
import type { AutomationOwnerRef } from '../../../../shared/automations/ownership/automation-owner-ref'
import { workflowAcceptsIssue } from '../../../../shared/automations/workflow-issue-selection'
import {
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { getAutomationListedTargetFromHostId } from '../automations/hosts/automation-host-client'
import {
  listAutomationsForOwner,
  runIssueWorkflowForOwner
} from '../automations/hosts/automation-scoped-list-client'

function issueWorkflowOwner(host: ExecutionHostId): AutomationOwnerRef | null {
  const state = useAppStore.getState()
  const target = getAutomationListedTargetFromHostId(host, state)
  if (target.kind === 'local') {
    return { authority: { kind: 'desktop' }, selector: { kind: 'self' } }
  }
  const environment = state.runtimeEnvironments.find((item) => item.id === target.environmentId)
  return environment
    ? {
        authority: {
          kind: 'runtime',
          environmentId: environment.id,
          pairingRevision: environment.pairingRevision ?? environment.createdAt
        },
        selector: { kind: 'self' }
      }
    : null
}

function IssueWorkflowForm({ host, close }: { host: ExecutionHostId; close(): void }) {
  const t = useTranslate()
  const [owner] = useState(() => issueWorkflowOwner(host))
  const [automations, setAutomations] = useState<Automation[]>()
  const [issueUrl, setIssueUrl] = useState('')
  const [selection, setSelection] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!owner) {
      return
    }
    let active = true
    void listAutomationsForOwner(owner).then(
      (result) => {
        if (active) {
          setAutomations(result.automations)
        }
      },
      (cause) => {
        if (active) {
          setError(String(cause))
        }
      }
    )
    return () => {
      active = false
    }
  }, [owner])
  const issue = githubWorkflowIssueFromUrl(issueUrl.trim())
  const choices = issue
    ? automations?.filter((automation) => workflowAcceptsIssue(automation, issue))
    : undefined
  const selected =
    choices?.find((automation) => automation.id === selection) ??
    (choices?.length === 1 ? choices[0] : undefined)

  const start = async () => {
    if (!owner || !selected || saving) {
      return
    }
    setSaving(true)
    setError('')
    try {
      const run = await runIssueWorkflowForOwner(owner, selected.id, issueUrl.trim())
      const state = useAppStore.getState()
      state.openAutomationsPage()
      state.setPendingAutomationRunNavigation({
        automationId: run.automationId,
        runId: run.id,
        hostId:
          owner.authority.kind === 'runtime'
            ? toRuntimeExecutionHostId(owner.authority.environmentId)
            : undefined,
        origin: 'runs'
      })
      close()
    } catch (cause) {
      setError(String(cause))
      setSaving(false)
    }
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void start()
      }}
    >
      <label className="grid gap-1 text-sm font-medium">
        {t('automations.pipeline.issueUrl', 'GitHub issue URL')}
        <Input
          type="url"
          value={issueUrl}
          disabled={saving}
          onChange={(event) => setIssueUrl(event.target.value)}
        />
      </label>
      {!!choices?.length && (
        <Select value={selected?.id ?? ''} onValueChange={setSelection} disabled={saving}>
          <SelectTrigger aria-label={t('automations.pipeline.selectWorkflow', 'Workflow')}>
            <SelectValue placeholder={t('automations.pipeline.selectWorkflow', 'Workflow')} />
          </SelectTrigger>
          <SelectContent>
            {choices.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {error && (
        <p role="alert" className="break-words text-xs text-destructive">
          {error}
        </p>
      )}
      {!error && choices?.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {t(
            'automations.pipeline.noIssueWorkflow',
            'No workflow on this host is configured for this issue repository.'
          )}
        </p>
      )}
      <Button type="submit" size="sm" disabled={!selected || saving}>
        {t('automations.pipeline.startIssue', 'Run issue workflow')}
      </Button>
    </form>
  )
}

export function WorkbenchIssueWorkflow({ host }: { host: ExecutionHostId }) {
  const [open, setOpen] = useState(false)
  const t = useTranslate()
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="xs" variant="outline">
          {t('automations.pipeline.startIssue', 'Run issue workflow')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end">
        {open && <IssueWorkflowForm host={host} close={() => setOpen(false)} />}
      </PopoverContent>
    </Popover>
  )
}
