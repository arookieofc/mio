import { useState } from 'react'
import { ArrowDown, GitBranch, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { useTranslate } from '@/i18n/use-translate'
import {
  AutomationPipelineSchema,
  MAX_AUTOMATION_PIPELINE_NODES,
  orderedPipelineNodes,
  type AutomationPipeline,
  type AutomationPipelineNode
} from '../../../../../shared/automations/automation-pipeline'

function levels(nodes: AutomationPipelineNode[]): AutomationPipelineNode[][] {
  const depth = new Map<string, number>()
  const layers: AutomationPipelineNode[][] = []
  for (const node of orderedPipelineNodes({ nodes })) {
    const level = Math.max(0, ...(node.dependsOn ?? []).map((id) => depth.get(id)! + 1))
    depth.set(node.id, level)
    ;(layers[level] ??= []).push(node)
  }
  return layers
}

export function PipelineGraphEditor({
  initial,
  onApply
}: {
  initial?: AutomationPipeline | null
  onApply: (pipeline: AutomationPipeline | null) => void
}) {
  const t = useTranslate()
  const [nodes, setNodes] = useState<AutomationPipelineNode[]>(
    initial?.nodes ?? [{ id: 'step-1', prompt: '' }]
  )
  const [selected, setSelected] = useState(nodes[0]?.id)
  const node = nodes.find((entry) => entry.id === selected)
  const change = (patch: Partial<AutomationPipelineNode>) =>
    setNodes(nodes.map((entry) => (entry.id === selected ? { ...entry, ...patch } : entry)))
  const parsed = AutomationPipelineSchema.safeParse({ nodes })
  const add = () => {
    let i = nodes.length + 1
    while (nodes.some((entry) => entry.id === `step-${i}`)) {
      i++
    }
    const id = `step-${i}`
    setNodes([...nodes, { id, prompt: '', ...(node ? { dependsOn: [node.id] } : {}) }])
    setSelected(id)
  }
  const remove = () => {
    const next = nodes
      .filter((entry) => entry.id !== selected)
      .map((entry) => ({
        ...entry,
        dependsOn: entry.dependsOn?.filter((id) => id !== selected)
      }))
    setNodes(next)
    setSelected(next[0]?.id)
  }
  const layers = levels(nodes)
  const downstream = new Set([selected])
  for (const layer of layers) {
    for (const entry of layer) {
      if (entry.dependsOn?.some((id) => downstream.has(id))) {
        downstream.add(entry.id)
      }
    }
  }
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="scrollbar-sleek grid min-h-0 flex-1 content-start gap-5 overflow-y-auto p-5 @lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label={t('automations.pipeline.graph', 'Task graph')} className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{t('automations.pipeline.nodes', 'Nodes')}</h3>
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
          {layers.map((layer, index) => (
            <div key={layer[0]!.id}>
              {index > 0 && (
                <ArrowDown
                  aria-hidden="true"
                  className="mx-auto my-1 size-4 text-muted-foreground"
                />
              )}
              <div className="flex flex-wrap justify-center gap-2 rounded-md border bg-muted/30 p-2">
                {layer.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex min-w-0 max-w-full flex-col items-center gap-1"
                  >
                    <Button
                      variant={entry.id === selected ? 'secondary' : 'outline'}
                      aria-pressed={entry.id === selected}
                      onClick={() => setSelected(entry.id)}
                      size="sm"
                      className="max-w-full"
                    >
                      <span className="truncate">{entry.name || entry.id}</span>
                    </Button>
                    {entry.dependsOn?.length ? (
                      <span className="flex max-w-full items-center gap-1 text-xs text-muted-foreground">
                        <GitBranch className="size-3 shrink-0" />
                        <span className="truncate">{entry.dependsOn.join(', ')}</span>
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
        {node && (
          <section className="flex min-w-0 flex-col gap-4 rounded-md border p-4">
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs text-muted-foreground">{node.id}</code>
              <Button variant="ghost" size="sm" onClick={remove}>
                <Trash2 />
                {t('automations.pipeline.removeNode', 'Remove node')}
              </Button>
            </div>
            <label className="grid gap-1.5 text-sm">
              {t('automations.pipeline.name', 'Display name')}
              <Input
                value={node.name ?? ''}
                placeholder={node.id}
                maxLength={120}
                onChange={(e) => change({ name: e.target.value || undefined })}
              />
            </label>
            <label className="grid gap-1.5 text-sm">
              {t('automations.pipeline.instructions', 'Worker instructions')}
              <Textarea
                value={node.prompt}
                rows={4}
                maxLength={8000}
                onChange={(e) => change({ prompt: e.target.value })}
              />
            </label>
            {nodes.length > 1 && (
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm">
                  {t('automations.pipeline.depends', 'Wait for')}
                </legend>
                {nodes
                  .filter((entry) => entry.id !== selected)
                  .map((entry) => (
                    <label key={entry.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={node.dependsOn?.includes(entry.id) ?? false}
                        disabled={downstream.has(entry.id)}
                        onCheckedChange={(checked) =>
                          change({
                            dependsOn: checked
                              ? [...(node.dependsOn ?? []), entry.id]
                              : node.dependsOn?.filter((id) => id !== entry.id)
                          })
                        }
                      />
                      <span className="break-all">{entry.name || entry.id}</span>
                    </label>
                  ))}
              </fieldset>
            )}
          </section>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
        <p className="text-xs text-muted-foreground">
          {nodes.length && !parsed.success
            ? t(
                'automations.pipeline.missingPrompt',
                'Enter worker instructions for every node and check its display name.'
              )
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
