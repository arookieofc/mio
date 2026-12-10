import type { WorkflowNodeDef } from './workflow-presets'

export function workflowStepGroups(nodes: readonly WorkflowNodeDef[]) {
  let duplicateRepair: string | undefined
  const repairFor = new Map<string, WorkflowNodeDef>()
  const primary = nodes.filter((node, index) => {
    const owner =
      node.kind === 'implement'
        ? (node.repairFor ??
          (node.id === 'fix-ci' && nodes[index - 1]?.id === 'ci' ? 'ci' : undefined))
        : undefined
    if (
      !owner ||
      !nodes.some((candidate) => candidate.id === owner && candidate.kind === 'verify')
    ) {
      return true
    }
    if (repairFor.has(owner)) {
      duplicateRepair = owner
    }
    repairFor.set(owner, node)
    return false
  })
  return { primary, repairFor, duplicateRepair }
}
