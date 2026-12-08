import { lazy, Suspense } from 'react'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { PipelineVisit } from '../../../../shared/automations/automation-pipeline'
import type { MapGraph } from './map/pipeline-map-layout'
import type { MapNodeKind } from './map/PipelineMapNode'

export type PipelineMapDetail = { caption: string; agent?: TuiAgent }

export type PipelineTopologyProps = {
  graph: MapGraph
  selected?: string
  onSelect: (id: string) => void
  onConnect?: (from: string, to: string) => void
  disabledNodes?: Set<string>
  detail?: ReadonlyMap<string, PipelineMapDetail>
  active?: Set<string>
  defaultAgent?: TuiAgent
  agents?: ReadonlyMap<string, TuiAgent>
  kinds?: Map<string, MapNodeKind>
  visits?: PipelineVisit[]
}

const PipelineMap = lazy(() => import('./map/PipelineMap'))

export function PipelineTopology(props: PipelineTopologyProps) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-80 rounded-lg border bg-muted/30" />}>
      <PipelineMap {...props} />
    </Suspense>
  )
}
