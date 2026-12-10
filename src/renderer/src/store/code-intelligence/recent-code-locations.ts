import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import {
  getRuntimeEnvironmentRegistration,
  type RuntimeEnvironmentRegistration
} from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot
} from '../../../../shared/file-access/cross-platform-path'
import { MERGE_LINES } from './code-navigation-history'

type RecentLocationOwner = {
  workspace: EditorSourceWorkspace
  pairing: RuntimeEnvironmentRegistration | undefined
}

type RecentPoint = {
  line: number
  column: number
  preview: string
}

export type RecentCodeLocation = RecentPoint & {
  id: number
  filePath: string
  relativePath: string
  workspace: EditorSourceWorkspace
}

type TrackedLocation = RecentCodeLocation & { owner: RecentLocationOwner; pathKey: string }
const MAX_RECENT_LOCATIONS = 100

export function captureRecentLocationOwner(
  workspace: EditorSourceWorkspace
): RecentLocationOwner | null {
  const target = workspace.target
  const pairing =
    target.kind === 'environment'
      ? getRuntimeEnvironmentRegistration(target.environmentId)
      : undefined
  return target.kind === 'local' || pairing ? { workspace, pairing } : null
}

export function isRecentLocationOwnerCurrent({ workspace, pairing }: RecentLocationOwner): boolean {
  const target = workspace.target
  return (
    target.kind === 'local' ||
    (pairing !== undefined && getRuntimeEnvironmentRegistration(target.environmentId) === pairing)
  )
}

function sameOwner(a: RecentLocationOwner, b: RecentLocationOwner): boolean {
  return (
    a.pairing === b.pairing &&
    a.workspace.worktreeId === b.workspace.worktreeId &&
    normalizeRuntimePathForComparison(a.workspace.root) ===
      normalizeRuntimePathForComparison(b.workspace.root)
  )
}

export class RecentCodeLocations {
  private visits: TrackedLocation[] = []
  private edits: TrackedLocation[] = []
  private nextId = 1

  record(owner: RecentLocationOwner, filePath: string, point: RecentPoint, edited: boolean): void {
    const relativePath = relativePathInsideRoot(owner.workspace.root, filePath)
    if (!relativePath || !isRecentLocationOwnerCurrent(owner)) {
      return
    }
    const entry: TrackedLocation = {
      ...point,
      preview: point.preview.trim().slice(0, 240),
      id: this.nextId++,
      filePath,
      relativePath,
      workspace: owner.workspace,
      owner,
      pathKey: normalizeRuntimePathForComparison(filePath)
    }
    this.visits = this.push(this.visits, entry)
    if (edited) {
      this.edits = this.push(this.edits, entry)
    }
  }

  mapFile(
    owner: RecentLocationOwner,
    filePath: string,
    map: (point: RecentCodeLocation) => RecentPoint
  ): void {
    if (!isRecentLocationOwnerCurrent(owner)) {
      return
    }
    const pathKey = normalizeRuntimePathForComparison(filePath)
    const remap = (item: TrackedLocation) =>
      pathKey === item.pathKey && sameOwner(owner, item.owner) ? { ...item, ...map(item) } : item
    this.visits = this.visits.map(remap)
    this.edits = this.edits.map(remap)
  }

  list(owner: RecentLocationOwner, editedOnly = false): readonly RecentCodeLocation[] {
    if (!isRecentLocationOwnerCurrent(owner)) {
      return []
    }
    return (editedOnly ? this.edits : this.visits).filter((entry) => sameOwner(owner, entry.owner))
  }

  private push(entries: TrackedLocation[], next: TrackedLocation): TrackedLocation[] {
    const retained = entries.filter(
      (old) =>
        !(
          old.pathKey === next.pathKey &&
          Math.abs(old.line - next.line) < MERGE_LINES &&
          sameOwner(old.owner, next.owner)
        ) && isRecentLocationOwnerCurrent(old.owner)
    )
    return [next, ...retained.slice(0, MAX_RECENT_LOCATIONS - 1)]
  }
}
