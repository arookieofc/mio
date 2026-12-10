import { toast } from 'sonner'
import { errorMessage } from '../../../../shared/errors/error-message'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { workflowCatalogKey } from './workflow-selection-store'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAppStore } from '@/store/index'
import {
  WORKFLOW_PRESETS,
  resolveNodeLabel,
  resolvePresetDescription,
  resolvePresetLabel,
  useWorkflowSelectionStore,
  type WorkflowNodeDef,
  type WorkflowNodeKind,
  type WorkflowPreset
} from './workflow-presets'
import {
  buildSampleWorkflowYaml,
  loadRepoYamlWorkflows,
  projectBugfixPreset,
  serializeWorkflowYaml
} from './workflow-yaml'
import { getDefaultNodeTemplate } from './workflow-node-templates'
import { runWithBusyFlag } from '@/lib/run-with-busy-flag'

function reportWorkflowEditError(error: unknown): void {
  toast.error(errorMessage(error))
}

export function useWorkflowCatalog({
  host,
  rootPath,
  connectionId,
  activeWorktreeId,
  t
}: {
  host: ExecutionHostId
  rootPath: string | null
  connectionId: string | undefined
  activeWorktreeId: string | undefined
  t: (key: string, defaultValue: string) => string
}) {
  const [yamlWorkflows, setYamlWorkflows] = useState<WorkflowPreset[]>([])
  const selectedPresetId = useWorkflowSelectionStore((s) => s.selectedWorkflowId)
  const setSelectedPresetId = useWorkflowSelectionStore((s) => s.setSelectedWorkflowId)
  const hiddenPresetIds = useWorkflowSelectionStore((s) => s.hiddenPresetIds)
  const triggerWorkflowRefresh = useWorkflowSelectionStore((s) => s.triggerWorkflowRefresh)
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const scope = workflowCatalogKey(host, rootPath)
  const presetNodesOverride = useWorkflowSelectionStore((s) => s.overrides[scope])
  const setOverride = useWorkflowSelectionStore((s) => s.setOverride)
  const getPresetLabel = useCallback((p: WorkflowPreset) => resolvePresetLabel(p, t), [t])
  const getPresetDesc = useCallback((p: WorkflowPreset) => resolvePresetDescription(p, t), [t])
  const getNodeLabel = useCallback((n: WorkflowNodeDef) => resolveNodeLabel(n, t), [t])

  const refreshYamlWorkflows = useCallback(async () => {
    if (!rootPath) {
      setYamlWorkflows([])
      return
    }
    // Why: the busy reset lives in a module-level helper so the compiler can compile this callback.
    await runWithBusyFlag(setRefreshing, async () => {
      const loaded = await loadRepoYamlWorkflows(rootPath, connectionId)
      setYamlWorkflows(loaded)
      if (
        loaded.length > 0 &&
        !loaded.some((w) => w.id === selectedPresetId) &&
        !WORKFLOW_PRESETS.some((p) => p.id === selectedPresetId)
      ) {
        setSelectedPresetId(loaded[0].id)
      }
    })
  }, [connectionId, rootPath, selectedPresetId, setSelectedPresetId])

  useEffect(() => {
    void refreshYamlWorkflows()
  }, [refreshYamlWorkflows])

  const visiblePresets = useMemo(
    () => WORKFLOW_PRESETS.filter((p) => !hiddenPresetIds.includes(p.id)),
    [hiddenPresetIds]
  )

  const allWorkflows = useMemo(
    () => (yamlWorkflows.length > 0 ? [...yamlWorkflows, ...visiblePresets] : visiblePresets),
    [visiblePresets, yamlWorkflows]
  )

  const baseSelectedPreset = useMemo(
    () =>
      (selectedPresetId === 'bugfix'
        ? projectBugfixPreset(yamlWorkflows, rootPath ?? null)
        : undefined) ??
      allWorkflows.find((p) => p.id === selectedPresetId) ??
      allWorkflows[0] ??
      WORKFLOW_PRESETS[0],
    [allWorkflows, selectedPresetId, yamlWorkflows, rootPath]
  )

  const selectedPreset = useMemo<WorkflowPreset>(() => {
    const overridden = presetNodesOverride?.[baseSelectedPreset.id]
    return overridden ? { ...baseSelectedPreset, nodes: overridden } : baseSelectedPreset
  }, [baseSelectedPreset, presetNodesOverride])

  const editingNode = useMemo(
    () => selectedPreset.nodes.find((n) => n.id === editingNodeId) ?? null,
    [editingNodeId, selectedPreset.nodes]
  )

  const persistNodes = useCallback(
    async (updatedNodes: WorkflowNodeDef[]) => {
      if (selectedPreset.id === 'bugfix' || selectedPreset.projectVerify) {
        return
      }
      const normalized = updatedNodes.map((n) => ({
        ...n,
        labelKey: undefined,
        defaultLabel: getNodeLabel(n)
      }))
      if (selectedPreset.filePath) {
        const content = serializeWorkflowYaml(
          getPresetLabel(selectedPreset),
          getPresetDesc(selectedPreset),
          normalized,
          selectedPreset.regression
        )
        await window.api.fs.writeFile({ filePath: selectedPreset.filePath, content, connectionId })
        await refreshYamlWorkflows()
        triggerWorkflowRefresh()
      } else {
        setOverride(scope, selectedPreset.id, normalized)
      }
    },
    [
      connectionId,
      getNodeLabel,
      getPresetDesc,
      getPresetLabel,
      refreshYamlWorkflows,
      selectedPreset,
      triggerWorkflowRefresh,
      scope,
      setOverride
    ]
  )

  const openYamlInEditor = useCallback(
    (filePath: string, relativePath: string) => {
      const state = useAppStore.getState()
      state.openFile({
        filePath,
        relativePath,
        worktreeId: activeWorktreeId ?? '',
        language: 'yaml',
        mode: 'edit'
      })
      state.setActiveView('terminal')
    },
    [activeWorktreeId]
  )

  const handleOpenOrCreateYaml = useCallback(
    async (createNew: boolean) => {
      if (!rootPath) {
        return
      }
      if (!createNew && selectedPreset.filePath) {
        const rel = selectedPreset.filePath.slice(rootPath.length).replace(/^[\\/]+/, '')
        openYamlInEditor(selectedPreset.filePath, rel)
        return
      }
      const slug = createNew ? `workflow-${Date.now().toString().slice(-4)}` : selectedPreset.id
      const fileName = `${slug}.yml`
      const relPath = `.mio/workflows/${fileName}`
      const filePath = `${rootPath.replace(/[\\/]+$/, '')}/${relPath}`
      const yamlContent = createNew
        ? buildSampleWorkflowYaml(`Custom Workflow (${slug})`)
        : selectedPreset.id === 'bugfix'
          ? serializeWorkflowYaml(
              getPresetLabel(selectedPreset),
              getPresetDesc(selectedPreset),
              [],
              {
                criterion: 'Describe the expected behaviour',
                command: 'node tests/reproduce.cjs',
                inputs: ['tests/reproduce.cjs'],
                failure: 'Defect reproduced',
                success: 'Expected behaviour observed',
                verify: 'Replace with the project verification command'
              }
            )
          : serializeWorkflowYaml(
              getPresetLabel(selectedPreset),
              getPresetDesc(selectedPreset),
              selectedPreset.nodes.map((n) => ({ ...n, defaultLabel: getNodeLabel(n) }))
            )
      await window.api.fs.writeFile({ filePath, content: yamlContent, connectionId })
      await refreshYamlWorkflows()
      triggerWorkflowRefresh()
      setSelectedPresetId(`yaml:${fileName}`)
      openYamlInEditor(filePath, relPath)
    },
    [
      connectionId,
      getNodeLabel,
      getPresetDesc,
      getPresetLabel,
      openYamlInEditor,
      refreshYamlWorkflows,
      rootPath,
      selectedPreset,
      setSelectedPresetId,
      triggerWorkflowRefresh
    ]
  )

  const handleInsertNode = useCallback(
    (insertIndex: number, kind: WorkflowNodeKind) => {
      const tpl = getDefaultNodeTemplate(kind, t)
      const newNode: WorkflowNodeDef = {
        id: `${kind}-${Date.now().toString().slice(-4)}`,
        kind,
        defaultLabel: tpl.label,
        defaultDescription: tpl.description,
        instruction: tpl.instruction
      }
      const nextNodes = [...selectedPreset.nodes]
      nextNodes.splice(insertIndex, 0, newNode)
      void persistNodes(nextNodes)
        .then(() => setEditingNodeId(newNode.id))
        .catch(reportWorkflowEditError)
    },
    [persistNodes, selectedPreset.nodes, t]
  )

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      if (selectedPreset.nodes.length <= 1) {
        return
      }
      const nextNodes = selectedPreset.nodes.filter((n) => n.id !== nodeId)
      void persistNodes(nextNodes)
        .then(() => setEditingNodeId((prev) => (prev === nodeId ? null : prev)))
        .catch(reportWorkflowEditError)
    },
    [persistNodes, selectedPreset.nodes]
  )

  const handleMoveNode = useCallback(
    async (nodeId: string, direction: -1 | 1) => {
      const idx = selectedPreset.nodes.findIndex((n) => n.id === nodeId)
      const targetIdx = idx + direction
      if (idx === -1 || targetIdx < 0 || targetIdx >= selectedPreset.nodes.length) {
        return
      }
      const nextNodes = [...selectedPreset.nodes]
      const [moved] = nextNodes.splice(idx, 1)
      nextNodes.splice(targetIdx, 0, moved)
      await persistNodes(nextNodes)
    },
    [persistNodes, selectedPreset.nodes]
  )

  const handleSaveNodeConfig = useCallback(
    async (
      nodeId: string,
      patch: {
        label?: string
        kind?: WorkflowNodeDef['kind']
        shell?: WorkflowNodeDef['shell']
        agent?: string
        model?: string
        instruction?: string
      }
    ) => {
      const updatedNodes = selectedPreset.nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              labelKey: undefined,
              defaultLabel: patch.label?.trim() || getNodeLabel(n),
              kind: patch.kind ?? n.kind,
              shell: patch.shell,
              agent: patch.agent,
              model: patch.model,
              instruction: patch.instruction
            }
          : n
      )
      await persistNodes(updatedNodes)
      setEditingNodeId(null)
    },
    [getNodeLabel, persistNodes, selectedPreset.nodes]
  )

  return {
    allWorkflows,
    selectedPreset,
    selectedPresetId,
    setSelectedPresetId,
    editingNodeId,
    setEditingNodeId,
    editingNode,
    refreshing,
    refreshYamlWorkflows,
    handleOpenOrCreateYaml,
    handleInsertNode,
    handleDeleteNode,
    handleMoveNode,
    handleSaveNodeConfig
  }
}
