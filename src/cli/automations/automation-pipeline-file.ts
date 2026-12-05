import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Automation } from '../../shared/automations/automation-definition'
import {
  AutomationPipelineSchema,
  type AutomationPipeline
} from '../../shared/automations/automation-pipeline'
import type { AutomationRun } from '../../shared/automations/history/automation-run'
import type { AutomationOwnerPrecondition } from '../../shared/automations/ownership/automation-owner-precondition'
import { pipelineExecutionDefaultsFromBot } from '../../shared/automations/pipeline-node-execution'
import type { Bot } from '../../shared/bot-types'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import type { HandlerContext } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import { formatAutomationRun } from './automation-format'
import { assertAutomationFieldsSupported } from './automation-host-support'
import {
  applyAutomationPipelineNodeConfigs,
  parseAutomationPipelineNodeConfigs,
  parseAutomationPipelineNodeOverrides,
  type PipelineNodeConfigEdit
} from './automation-pipeline-node-flags'

export async function readAutomationPipeline(
  flags: Map<string, string | boolean>,
  cwd: string,
  editing: boolean
) {
  const file = getOptionalStringFlag(flags, 'pipeline-file')
  if (file === undefined) {
    return undefined
  }
  if (editing && file === 'none') {
    return null
  }
  try {
    const contents = await readFile(resolve(cwd, file), 'utf8')
    return AutomationPipelineSchema.parse(JSON.parse(contents))
  } catch (error) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Could not read pipeline ${file}: ${String(error)}`
    )
  }
}

/** Execute `mio automations run <id> [--node-override ...]`. */
export async function runAutomationCommand(
  { flags, client, json }: Pick<HandlerContext, 'flags' | 'client' | 'json'>,
  resolveOwner: (id: string) => Promise<AutomationOwnerPrecondition | undefined>
): Promise<void> {
  const id = getRequiredStringFlag(flags, 'id')
  const nodeOverrides = parseAutomationPipelineNodeOverrides(flags)
  const expectedOwner = await resolveOwner(id)
  const result = await client.call<{ run: AutomationRun }>('automation.runNow', {
    id,
    ...(expectedOwner ? { expectedOwner } : {}),
    ...(nodeOverrides ? { nodeOverrides } : {})
  })
  const environment = getOptionalStringFlag(flags, 'environment') ?? process.env.MIO_ENVIRONMENT
  const preserveConnectionSettings = Boolean(
    (client.isRemote && !environment) || process.env.MIO_USER_DATA_PATH
  )
  printResult(
    { ...result, result: { ...result.result, runId: result.result.run.id } },
    json,
    (value) => formatAutomationRun(value, { environment, preserveConnectionSettings })
  )
}

/** Read `--pipeline-file` and `--node-config` together for `automations edit`, refusing contradictions early. */
export async function readAutomationEditPipelineFlags(
  flags: Map<string, string | boolean>,
  cwd: string
): Promise<{
  pipeline: AutomationPipeline | null | undefined
  nodeConfigs: PipelineNodeConfigEdit[] | undefined
}> {
  const pipeline = await readAutomationPipeline(flags, cwd, true)
  const nodeConfigs = parseAutomationPipelineNodeConfigs(flags)
  if (pipeline === null && nodeConfigs) {
    throw new RuntimeClientError(
      'invalid_argument',
      '--node-config cannot be combined with --pipeline-file none.'
    )
  }
  return { pipeline, nodeConfigs }
}

/** Resolve the edited pipeline when `--node-config` is passed to `automations edit`. */
export async function resolveEditedPipelineNodes(args: {
  client: RuntimeClient
  pipeline: AutomationPipeline | null | undefined
  nodeConfigs: readonly PipelineNodeConfigEdit[] | undefined
  current: Pick<Automation, 'pipeline' | 'bot' | 'agentId'>
  editedBot: Automation['bot']
  liveBot: Pick<Bot, 'agent' | 'launch'> | undefined
  editedAgentId: Automation['agentId'] | undefined
}): Promise<AutomationPipeline | null | undefined> {
  if (!args.nodeConfigs) {
    return args.pipeline
  }
  const basePipeline = args.pipeline ?? args.current.pipeline
  if (!basePipeline) {
    throw new RuntimeClientError(
      'invalid_argument',
      '--node-config applies only to an automation with a pipeline.'
    )
  }
  const effectiveSetup = args.editedBot?.agentSetup ?? args.current.bot?.agentSetup
  const defaults = effectiveSetup
    ? pipelineExecutionDefaultsFromBot(effectiveSetup)
    : args.liveBot
      ? pipelineExecutionDefaultsFromBot(args.liveBot)
      : { agent: args.editedAgentId ?? args.current.agentId }
  const updated = applyAutomationPipelineNodeConfigs(basePipeline, args.nodeConfigs, defaults)
  await assertAutomationFieldsSupported(args.client, { pipeline: updated })
  return updated
}
