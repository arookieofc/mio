import type { Automation } from '../automation-definition'
import { folderIdOfSelector } from '../../workspace/identity/workspace-scope'

export function automationFolderWorkflowId(
  automation: Pick<Automation, 'bot' | 'projectId' | 'workspaceId' | 'workspaceMode' | 'pipeline'>
): string | undefined {
  return !automation.bot &&
    !automation.projectId &&
    automation.pipeline &&
    automation.workspaceMode === 'existing' &&
    automation.workspaceId
    ? folderIdOfSelector(automation.workspaceId)
    : undefined
}
