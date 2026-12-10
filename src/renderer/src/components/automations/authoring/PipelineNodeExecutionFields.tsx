import { Input } from '@/components/ui/input'
import { AgentVariantIcon } from '@/components/agent/icons/AgentVariantIcon'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import {
  isTuiAgent,
  TUI_AGENT_CONFIG
} from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import type { AutomationPipelineNode } from '../../../../../shared/automations/automation-pipeline'
import {
  PIPELINE_NODE_EFFORT_MAX_LENGTH,
  PIPELINE_NODE_MODEL_MAX_LENGTH
} from '../../../../../shared/automations/pipeline-node-execution'

const DEFAULT_AGENT_VALUE = '__default__'
const PIPELINE_AGENT_OPTIONS = Object.keys(TUI_AGENT_CONFIG)
  .filter(isTuiAgent)
  .sort((a, b) => a.localeCompare(b))

export function PipelineNodeExecutionFields({
  node,
  defaultAgent,
  onChange
}: {
  node: AutomationPipelineNode
  defaultAgent?: TuiAgent
  onChange: (patch: Partial<AutomationPipelineNode>) => void
}) {
  const t = useTranslate()
  const agent = node.workerLaunch?.agent ?? node.agent
  const model = node.workerLaunch ? node.workerLaunch.model : node.model
  const update = (patch: Pick<AutomationPipelineNode, 'agent' | 'model' | 'effort'>) => {
    if (!node.workerLaunch) {
      onChange(patch)
      return
    }
    const next = { agent, model, ...patch }
    onChange({
      ...next,
      workerLaunch: next.agent ? { agent: next.agent, model: next.model } : undefined
    })
  }
  const handleAgentChange = (value: string) => {
    const nextAgent = value === DEFAULT_AGENT_VALUE || !isTuiAgent(value) ? undefined : value
    if (nextAgent !== agent) {
      update({ agent: nextAgent, model: undefined, effort: undefined })
    }
  }
  const handleModelChange = (raw: string) => {
    const nextModel = raw || undefined
    update({
      model: nextModel,
      ...(nextModel === undefined ? { effort: undefined } : {})
    })
  }
  return (
    <div className="grid gap-2 border-t pt-3">
      <div className="grid gap-1 text-sm">
        <span>{t('automations.pipeline.agent', 'Worker agent')}</span>
        <Select value={agent ?? DEFAULT_AGENT_VALUE} onValueChange={handleAgentChange}>
          <SelectTrigger size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={DEFAULT_AGENT_VALUE}>
              {defaultAgent && <AgentVariantIcon agent={defaultAgent} size={16} />}
              {t('automations.pipeline.defaultAgent', 'Automation default')}
            </SelectItem>
            {PIPELINE_AGENT_OPTIONS.map((agent) => (
              <SelectItem key={agent} value={agent}>
                <span className="inline-flex items-center gap-2">
                  <AgentVariantIcon agent={agent} size={16} />
                  {getAgentLabel(agent)}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <label className="grid gap-1 text-sm">
        {t('automations.pipeline.model', 'Model')}
        <Input
          value={model ?? ''}
          placeholder={t('automations.pipeline.defaultModel', 'Default model')}
          maxLength={PIPELINE_NODE_MODEL_MAX_LENGTH}
          onChange={(e) => handleModelChange(e.target.value)}
        />
      </label>
      <label className="grid gap-1 text-sm">
        {t('automations.pipeline.effort', 'Effort')}
        <Input
          value={node.effort ?? ''}
          disabled={!model?.trim()}
          placeholder={t('automations.pipeline.defaultEffort', 'Default effort (requires model)')}
          maxLength={PIPELINE_NODE_EFFORT_MAX_LENGTH}
          onChange={(e) => update({ effort: e.target.value || undefined })}
        />
      </label>
    </div>
  )
}
