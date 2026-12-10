import { invalidateLocalWorktreeMetadataPruneInputs } from '../../workspaces/catalog/local-worktree-metadata-prune-gate'
import {
  assertAutomationOwnerFence,
  type AutomationOwnerPrecondition
} from '../../../shared/automations/ownership/automation-owner-precondition'
import { automationProjectionContext } from './automation-owner-projection'
import type { AutomationDefinitionOperations } from './automation-definition-operations'

export function deleteAutomation(
  operations: AutomationDefinitionOperations,
  id: string,
  options?: { expectedOwner?: AutomationOwnerPrecondition }
): void {
  const automation = (operations.state.automations ?? []).find((entry) => entry.id === id)
  if (automation) {
    assertAutomationOwnerFence({
      automation,
      expectedOwner: options?.expectedOwner,
      operation: 'mutate',
      context: automationProjectionContext(operations.state, operations.storageAuthority, false)
    })
  }
  if (
    operations.state.automationRuns?.some(
      (run) =>
        run.automationId === id &&
        run.checkoutReservation &&
        (run.status === 'dispatching' || run.status === 'dispatched')
    )
  ) {
    throw new Error(
      'This workflow is using its checkout. Settle the active run before deleting it.'
    )
  }
  operations.state.automations = (operations.state.automations ?? []).filter(
    (entry) => entry.id !== id
  )
  operations.state.automationRuns = (operations.state.automationRuns ?? []).filter(
    (entry) => entry.automationId !== id
  )
  operations.recordAutomationRunsMutation?.(operations.state.automationRuns)
  // Removing definitions and unfinished runs releases their workspace claims (#17775).
  invalidateLocalWorktreeMetadataPruneInputs()
  operations.flush()
}
