import { useState } from 'react'
import { Link2, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { useTranslate } from '@/i18n/use-translate'
import {
  AutomationPipelineSchema,
  DEFAULT_PIPELINE_STEPS,
  MAX_AUTOMATION_PIPELINE_NODES,
  MAX_PIPELINE_STEPS,
  pipelineGraph,
  type AutomationPipeline,
  type AutomationPipelineNode
} from '../../../../../shared/automations/automation-pipeline'
import { PipelineTopology } from '../PipelineTopology'
import { PipelineNodeExecutionFields } from './PipelineNodeExecutionFields'
import { runtimePipelineNode } from '../../../../../shared/automations/pipeline-runtime'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'

export function PipelineGraphEditor({
  initial,
  defaultAgent,
  onApply
}: {
  initial?: AutomationPipeline | null
  defaultAgent?: TuiAgent
  onApply: (pipeline: AutomationPipeline | null) => void
}) {
  const t = useTranslate()
  const [draft, setDraft] = useState<AutomationPipeline>(() => {
    const graph = pipelineGraph(initial ?? { nodes: [{ id: 'step-1', prompt: '' }] })
    return { ...graph, entry: initial?.entry }
  })
  const [selected, setSelected] = useState(draft.nodes[0]?.id)
  const [connecting, setConnecting] = useState(false)
  const graph = pipelineGraph(draft)
  const { nodes, edges } = graph
  const node = nodes.find((item) => item.id === selected)
  const explicit = draft.entry ? [draft.entry].flat() : []
  const outgoing = edges.filter((edge) => edge.from === selected)
  const parsed = AutomationPipelineSchema.safeParse(draft)
  const changeNode = (patch: Partial<AutomationPipelineNode>) =>
    setDraft({
      ...draft,
      nodes: nodes.map((item) => (item.id === selected ? { ...item, ...patch } : item))
    })
  const connect = (from: string, to: string) => {
    if (!edges.some((edge) => edge.from === from && edge.to === to)) {
      setDraft({ ...draft, edges: [...edges, { from, to }] })
    }
    setConnecting(false)
    setSelected(from)
  }
  const select = (id: string) => {
    if (connecting && node) {
      connect(node.id, id)
    } else {
      setSelected(id)
    }
  }
  const add = () => {
    const ids = new Set(nodes.map((item) => item.id))
    let ordinal = nodes.length + 1
    while (ids.has(`step-${ordinal}`)) {
      ordinal++
    }
    const id = `step-${ordinal}`
    setDraft({
      ...draft,
      nodes: [...nodes, { id, prompt: '' }],
      edges: node ? [...edges, { from: node.id, to: id }] : edges
    })
    setConnecting(false)
    setSelected(id)
  }
  const remove = () => {
    const rest = nodes.filter((item) => item.id !== selected)
    const entries = explicit.filter((id) => id !== selected)
    setDraft({
      ...draft,
      nodes: rest,
      edges: edges.filter((edge) => edge.from !== selected && edge.to !== selected),
      entry: entries.length ? entries : undefined
    })
    setConnecting(false)
    setSelected(rest[0]?.id)
  }
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="scrollbar-sleek grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(18rem,0.48fr)]">
        <section className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {t('automations.pipeline.graph', 'Task graph')}
            </h3>
            <Button
              variant="outline"
              size="sm"
              disabled={nodes.length >= MAX_AUTOMATION_PIPELINE_NODES}
              onClick={add}
            >
              <Plus />
              {t('automations.pipeline.addNode', 'Add node')}
            </Button>
          </div>
          <PipelineTopology
            graph={graph}
            defaultAgent={defaultAgent}
            selected={selected}
            onSelect={select}
            onConnect={connect}
            disabledNodes={connecting ? new Set(outgoing.map((edge) => edge.to)) : undefined}
          />
          {connecting && (
            <p role="status" className="text-xs text-muted-foreground">
              {t('automations.pipeline.pickTarget', 'Select a target node in the graph.')}
            </p>
          )}
          <label className="flex items-center justify-between gap-2 text-sm">
            {t('automations.pipeline.maxSteps', 'Maximum visits per run')}
            <Input
              className="w-20"
              type="number"
              min={1}
              max={MAX_PIPELINE_STEPS}
              value={Number.isNaN(draft.maxSteps) ? '' : (draft.maxSteps ?? DEFAULT_PIPELINE_STEPS)}
              onChange={(e) => setDraft({ ...draft, maxSteps: e.target.valueAsNumber })}
            />
          </label>
        </section>
        {node && (
          <section className="flex min-w-0 flex-col gap-3 rounded-md border p-3">
            <div className="flex items-center justify-between gap-2">
              <code className="truncate text-xs text-muted-foreground">{node.id}</code>
              <Button variant="ghost" size="sm" onClick={remove}>
                <Trash2 />
                {t('automations.pipeline.removeNode', 'Remove node')}
              </Button>
            </div>
            <label className="grid gap-1 text-sm">
              {t('automations.pipeline.name', 'Display name')}
              <Input
                value={node.name ?? ''}
                placeholder={node.id}
                maxLength={120}
                onChange={(e) => changeNode({ name: e.target.value || undefined })}
              />
            </label>
            <label className="grid gap-1 text-sm">
              {t('automations.pipeline.instructions', 'Worker instructions')}
              <Textarea
                value={node.prompt}
                rows={3}
                maxLength={8000}
                onChange={(e) => changeNode({ prompt: e.target.value })}
              />
            </label>
            {!runtimePipelineNode(node) && (
              <>
                <label className="flex items-center justify-between gap-2 text-sm">
                  {t('automations.pipeline.workerAttempts', 'Maximum worker attempts')}
                  <Input
                    className="w-20"
                    type="number"
                    min={1}
                    max={5}
                    value={node.workerAttempts ?? 1}
                    onChange={(event) => {
                      const attempts = event.target.valueAsNumber
                      changeNode({
                        workerAttempts:
                          attempts === 1 || Number.isNaN(attempts) ? undefined : attempts
                      })
                    }}
                  />
                </label>
                <PipelineNodeExecutionFields
                  node={node}
                  defaultAgent={defaultAgent}
                  onChange={changeNode}
                />
              </>
            )}
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={explicit.includes(node.id)}
                onCheckedChange={(checked) => {
                  const entries = checked
                    ? [...explicit, node.id]
                    : explicit.filter((id) => id !== node.id)
                  setDraft({ ...draft, entry: entries.length ? entries : undefined })
                }}
              />
              {t('automations.pipeline.explicitEntry', 'Use as explicit entry')}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={node.join === 'all'}
                onCheckedChange={(checked) => changeNode({ join: checked ? 'all' : undefined })}
              />
              {t('automations.pipeline.join', 'Wait for every incoming route')}
            </label>
            <div className="flex items-center justify-between gap-2 border-t pt-3">
              <h4 className="text-sm font-medium">
                {t('automations.pipeline.outgoing', 'Outgoing edges')}
              </h4>
              <Button
                size="sm"
                variant="outline"
                disabled={!connecting && outgoing.length === nodes.length}
                aria-pressed={connecting}
                onClick={() => setConnecting(!connecting)}
              >
                <Link2 />
                {connecting
                  ? t('common.cancel', 'Cancel')
                  : t('automations.pipeline.connect', 'Connect')}
              </Button>
            </div>
            {outgoing.map((edge) => {
              const name = nodes.find((item) => item.id === edge.to)?.name || edge.to
              const label = t('automations.pipeline.condition', 'Route to {{name}} when', { name })
              return (
                <div key={edge.to} className="grid gap-1">
                  <label
                    htmlFor={`when-${edge.from}-${edge.to}`}
                    className="break-words text-xs text-muted-foreground"
                  >
                    {label}
                  </label>
                  <div className="flex gap-1">
                    <Input
                      id={`when-${edge.from}-${edge.to}`}
                      value={edge.when ?? ''}
                      maxLength={500}
                      placeholder={t('automations.pipeline.always', 'Always')}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          edges: edges.map((item) =>
                            item === edge ? { ...edge, when: e.target.value || undefined } : item
                          )
                        })
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('automations.pipeline.removeEdge', 'Remove edge to {{name}}', {
                        name
                      })}
                      onClick={() =>
                        setDraft({ ...draft, edges: edges.filter((item) => item !== edge) })
                      }
                    >
                      <X />
                    </Button>
                  </div>
                </div>
              )
            })}
          </section>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground" role="status">
          {nodes.length && !parsed.success
            ? nodes.some((item) => !item.prompt.trim() || item.name?.trim() === '')
              ? t(
                  'automations.pipeline.missingPrompt',
                  'Enter worker instructions for every node and check its display name.'
                )
              : !graph.entry.length
                ? t('automations.pipeline.needEntry', 'Select an explicit entry for this cycle.')
                : (parsed.error.issues.find((entry) => entry.code === 'custom')?.message ??
                  t(
                    'automations.pipeline.invalid',
                    'Check entry reachability, edge conditions and the visit limit.'
                  ))
            : t('automations.pipeline.future', 'Changes apply to future runs.')}
        </p>
        <Button
          disabled={!!nodes.length && !parsed.success}
          onClick={() => onApply(parsed.success ? parsed.data : null)}
        >
          {nodes.length
            ? t('automations.pipeline.apply', 'Apply workflow')
            : t('automations.pipeline.clear', 'Remove workflow')}
        </Button>
      </footer>
    </div>
  )
}
