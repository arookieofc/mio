import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import {
  CircleCheck,
  GitCommitHorizontal,
  GitMerge,
  LogIn,
  ScanSearch,
  Terminal
} from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { AgentVariantIcon } from '@/components/agent/icons/AgentVariantIcon'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { AutomationPipelineNode } from '../../../../../shared/automations/automation-pipeline'

const glyphs = {
  worker: null,
  command: Terminal,
  check: CircleCheck,
  review: ScanSearch,
  commit: GitCommitHorizontal,
  merge: GitMerge
}
export type MapNodeKind = keyof typeof glyphs

export function pipelineNodeKind(node: AutomationPipelineNode): MapNodeKind {
  if (node.githubGate) {
    return node.githubGate.kind === 'merge' ? 'merge' : 'check'
  }
  const gate = node.testGate
  if (!gate) {
    return 'worker'
  }
  if (!('workingTree' in gate)) {
    return 'check'
  }
  if (gate.operation === 'commit' || gate.operation === 'review') {
    return gate.operation
  }
  return gate.replay === 'never' ? 'command' : 'check'
}

export type WorkflowMapNode = Node<
  {
    title: string
    caption: string
    kind: MapNodeKind
    agent?: TuiAgent
    entry: boolean
    active: boolean
    disabled: boolean
    current: boolean
    select: (id: string) => void
  },
  'workflow'
>

export function PipelineMapNode({ id, data, isConnectable }: NodeProps<WorkflowMapNode>) {
  const t = useTranslate()
  const kindLabels = {
    worker: t('automations.map.worker', 'Agent'),
    command: t('automations.map.command', 'Command'),
    check: t('automations.map.check', 'Check'),
    review: t('automations.map.review', 'Review'),
    commit: t('automations.map.commit', 'Commit'),
    merge: t('automations.map.merge', 'Merge')
  }
  const Icon = glyphs[data.kind]
  const executor = data.agent ? getAgentLabel(data.agent) : kindLabels[data.kind]
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={isConnectable} />
      <div
        data-workflow-kind={data.kind}
        className={cn(
          'h-full overflow-hidden rounded-md border bg-card text-card-foreground shadow-xs',
          data.current && 'ring-2 ring-ring/60',
          data.active && 'ring-1 ring-workflow-progress'
        )}
      >
        <Button
          variant="ghost-inset"
          disabled={data.disabled}
          aria-pressed={data.current}
          onClick={() => data.select(id)}
          className="h-full w-full cursor-grab active:cursor-grabbing"
        >
          <span className="flex w-full min-w-0 flex-col gap-2 text-left">
            <span className="flex min-w-0 items-center gap-2">
              <span
                data-workflow-glyph={data.agent ? undefined : ''}
                className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-foreground"
              >
                {data.agent ? (
                  <AgentVariantIcon agent={data.agent} size={20} />
                ) : Icon ? (
                  <Icon className="size-4" />
                ) : (
                  <AgentIcon agent={null} size={18} />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold" title={data.title}>
                  {data.title}
                </span>
                <span
                  className="truncate text-xs font-normal text-muted-foreground"
                  title={executor}
                >
                  {executor}
                </span>
              </span>
              {data.entry && (
                <LogIn
                  className="ml-auto size-3 shrink-0"
                  aria-label={t('automations.pipeline.entry', 'Entry')}
                />
              )}
            </span>
            <span
              className="line-clamp-2 whitespace-normal break-words border-t pt-1.5 text-xs font-normal text-muted-foreground"
              title={data.caption}
            >
              {data.caption}
            </span>
          </span>
        </Button>
      </div>
      <Handle type="source" position={Position.Right} isConnectable={isConnectable} />
      <Handle
        id="return-out"
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        style={{ left: '66%', opacity: 0 }}
      />
      <Handle
        id="return-in"
        type="target"
        position={Position.Bottom}
        isConnectable={false}
        style={{ left: '34%', opacity: 0 }}
      />
    </>
  )
}
