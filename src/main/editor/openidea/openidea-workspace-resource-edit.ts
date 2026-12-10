import { relative } from 'node:path'
import type {
  OpenIdeaRenameFile,
  OpenIdeaResourcePreview,
  OpenIdeaWorkspaceEditStep
} from '../../../shared/rpc-contract/editor/openidea-workspace-edit'
import { resourcePathContains, resourcePathKey } from './openidea-resource-path'
import { workspaceResourcePathPlan } from './openidea-resource-path-plan'

type ResourceOperation =
  | { kind: 'create'; path: string; overwrite: boolean }
  | { kind: 'rename'; from: string; to: string }
  | { kind: 'delete'; path: string; recursive: boolean }

export type FileOperation =
  | (OpenIdeaRenameFile & { kind: 'edit'; version?: number | null })
  | ResourceOperation

export type WorkspaceEdit = {
  files: FileOperation[]
  preconditions: { path: string; hash: string }[]
}

type Move = { from: string; to: string }

export async function prepareWorkspaceResourceEdit(
  root: string,
  edit: WorkspaceEdit,
  mode: OpenIdeaResourcePreview = true
) {
  const plan = workspaceResourcePathPlan(root, mode === 'directories')
  const steps: OpenIdeaWorkspaceEditStep[] = []
  const moves: Move[] = []
  const textBatch = new Map<string, OpenIdeaRenameFile>()
  const textFiles = new Map<string, OpenIdeaRenameFile>()

  function createParents(parents: readonly string[]) {
    for (const folder of parents) {
      steps.push({
        id: steps.length,
        kind: 'create',
        path: relative(root, folder),
        directory: true
      })
    }
  }

  for (const operation of edit.files) {
    if (operation.kind === 'edit') {
      const path = await plan.requireFile(operation.path)
      const key = resourcePathKey(path)
      let batch = textBatch.get(key)
      if (!batch) {
        batch = { path: relative(root, path), edits: [] }
        textBatch.set(key, batch)
        steps.push({ id: steps.length, kind: 'edit', file: batch })
      }
      const aggregate = textFiles.get(key) ?? { path: batch.path, edits: [] }
      for (const change of operation.edits) {
        batch.edits.push(change)
        aggregate.edits.push(change)
      }
      textFiles.set(key, aggregate)
      continue
    }
    textBatch.clear()
    if (operation.kind === 'rename') {
      const move = await plan.move(operation.from, operation.to)
      createParents(move.parents)
      steps.push({
        id: steps.length,
        kind: 'rename',
        from: relative(root, move.from),
        to: relative(root, move.to),
        ...(move.directory ? { directory: true } : {})
      })
      moves.push({ from: resourcePathKey(move.from), to: resourcePathKey(move.to) })
    } else if (operation.kind === 'create' && operation.overwrite === false) {
      const created = await plan.create(operation.path)
      createParents(created.parents)
      steps.push({ id: steps.length, kind: 'create', path: relative(root, created.path) })
    } else if (operation.kind === 'delete') {
      const removed = await plan.remove(operation.path, operation.recursive)
      steps.push({
        id: steps.length,
        kind: 'delete',
        path: relative(root, removed.path),
        ...(removed.directory ? { directory: true, recursive: operation.recursive } : {})
      })
    } else {
      throw new Error('Workspace edits cannot overwrite resources.')
    }
  }

  const { roots, affectsResource, checkPaths } = await plan.finalize(edit.preconditions)
  return {
    steps,
    files: [...textFiles.values()],
    affectsResource,
    checkPaths,
    matchesReceipt(paths: string[], appliedMoves: Move[]) {
      const reported = new Set(paths.map(resourcePathKey))
      return (
        [...roots.keys()].every((path) => reported.has(path)) &&
        [...reported].every((path) =>
          [...roots.keys()].some((root) => resourcePathContains(root, path))
        ) &&
        appliedMoves.length === moves.length &&
        appliedMoves.every(
          ({ from, to }, index) =>
            resourcePathKey(from) === moves[index].from && resourcePathKey(to) === moves[index].to
        )
      )
    }
  }
}

export type WorkspaceResourceEdit = Awaited<ReturnType<typeof prepareWorkspaceResourceEdit>>
