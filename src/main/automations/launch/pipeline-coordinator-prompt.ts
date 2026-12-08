import type { AutomationPipeline } from '../../../shared/automations/automation-pipeline'
import { runtimePipelineNode } from '../../../shared/automations/pipeline-runtime'

export function pipelineCoordinatorPrompt({
  runId,
  objective,
  agent,
  pipeline,
  context
}: {
  runId: string
  objective: string
  agent: string
  pipeline: AutomationPipeline
  context?: string
}): string {
  return [
    objective,
    `You coordinate workflow ${runId}. Each agent visit gets a new Task and worker chat. Use the orchestration skill and honor the user's latest instructions in this chat, including requests to pause or redirect. The graph snapshot and all visits are in mio orchestration task-list --run ${runId} --graph --brief --full --json.`,
    `Start ready agent visits with mio orchestration worker-start --run ${runId} --task <taskId> --agent ${agent} --worktree current --keep-open. Use these existing Tasks. End your turn after dispatch and resume on worker mail.`,
    `After a completed visit, read its report and outgoing edges. For matching edges run mio orchestration task-route --run ${runId} --id <completedTaskId> --next <targetNodeId[,targetNodeId...]> --reason "<evidence for the route>" once. A back edge starts a fresh round. Use --finish to end that branch early or --hold "<question>" to wait for the user's decision. A leaf ends automatically. Read ready Tasks again after routing. Report a failure or step limit and summarize when finished.`,
    pipeline.nodes.some(runtimePipelineNode)
      ? 'Mio executes managed visits and routes them from recorded evidence. Start only agent visits. If only managed visits are ready, end this turn now so Mio can execute them and wake you.'
      : undefined,
    pipeline.nodes.some((node) => node.testGate && 'regression' in node.testGate)
      ? "If the worker reports a product decision that the user's intent and acceptance criterion do not settle, hold the visit with that question before routing to the next check."
      : undefined,
    pipeline.nodes.some((node) => node.githubGate && !node.githubGate.automatic)
      ? 'On a node with githubGate, use mio orchestration task-route --verify-github --run <runId> --id <taskId>. On the first checks visit include --pr <number> from the worker report. Mio routes from verified GitHub results. If the gate is waiting, verify again after the checks or user action. Leave merging to the user.'
      : undefined,
    context
  ]
    .filter(Boolean)
    .join('\n\n')
}
