import { useAppStore } from '@/store/index'
import type { AutomationRun } from '../../../../shared/automations/history/automation-run'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
export function openWorkflowRun(
  host: ExecutionHostId,
  run: Pick<AutomationRun, 'id' | 'automationId'>
) {
  const app = useAppStore.getState()
  app.openAutomationsPage()
  app.setPendingAutomationRunNavigation({
    automationId: run.automationId,
    runId: run.id,
    hostId: host,
    origin: 'runs'
  })
}
