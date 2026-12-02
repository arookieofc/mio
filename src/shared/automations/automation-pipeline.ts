import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type { Automation } from './automation-definition'

export const MAX_AUTOMATION_PIPELINE_NODES = 32

export type AutomationPipelineNode = {
  id: string
  name?: string
  prompt: string
  dependsOn?: string[]
}
export type AutomationPipeline = { nodes: AutomationPipelineNode[] }

/** The store requires every dependency to exist when its Task is inserted. */
export function orderedPipelineNodes({ nodes }: AutomationPipeline): AutomationPipelineNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  if (byId.size !== nodes.length) {
    throw new Error('Each pipeline node needs a unique id.')
  }
  const ordered: AutomationPipelineNode[] = []
  const visiting = new Set<string>()
  const visited = new Set<string>()
  function visit(node: AutomationPipelineNode): void {
    if (visited.has(node.id)) {
      return
    }
    if (visiting.has(node.id)) {
      throw new Error(`Pipeline dependencies form a cycle at ${node.id}.`)
    }
    visiting.add(node.id)
    for (const id of node.dependsOn ?? []) {
      const dependency = byId.get(id)
      if (!dependency) {
        throw new Error(`Pipeline node ${node.id} needs an unknown node, ${id}.`)
      }
      visit(dependency)
    }
    visiting.delete(node.id)
    visited.add(node.id)
    ordered.push(node)
  }
  nodes.forEach(visit)
  return ordered
}

export const AutomationPipelineSchema = lazyZodSchema(() => {
  const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/)
  return z
    .strictObject({
      nodes: z
        .array(
          z.strictObject({
            id,
            name: z.string().trim().min(1).max(120).optional(),
            prompt: z.string().trim().min(1).max(8000),
            dependsOn: z.array(id).max(MAX_AUTOMATION_PIPELINE_NODES).optional()
          })
        )
        .min(1)
        .max(MAX_AUTOMATION_PIPELINE_NODES)
    })
    .superRefine((pipeline, ctx) => {
      try {
        orderedPipelineNodes(pipeline)
      } catch (error) {
        ctx.addIssue({ code: 'custom', message: String(error) })
      }
    })
})

export function assertPipelineTarget(automation: Pick<Automation, 'pipeline' | 'bot'>): void {
  if (!automation.pipeline) {
    return
  }
  AutomationPipelineSchema.parse(automation.pipeline)
  if (automation.bot?.runsIn !== 'new' || automation.bot.resultsTo !== 'none') {
    throw new Error(
      'A pipeline runs in a dedicated bot chat. Use --runs-in new and --results-to none.'
    )
  }
}
