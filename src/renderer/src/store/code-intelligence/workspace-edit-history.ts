import { create } from 'zustand'
import { translate as t } from '@/i18n/i18n'
import {
  isPathInsideOrEqual,
  normalizeRuntimePathForComparison
} from '../../../../shared/file-access/cross-platform-path'

type Direction = 'undo' | 'redo'
type AffectedPaths = {
  paths: ReadonlySet<string>
  directoryPaths?: ReadonlySet<string>
}
type HistoryEntry = AffectedPaths & {
  ticket: string
  scope: string
  undone: boolean
  expiresAt: number
  restore: (direction: Direction) => Promise<void>
  release: () => void
}

export const useWorkspaceEditHistory = create<{ entries: readonly HistoryEntry[] }>(() => ({
  entries: []
}))

const scopesInFlight = new Map<string, AffectedPaths>()

export function workspaceEditHistoryScope(
  worktreeId: string,
  root: string,
  environmentId: string | null | undefined,
  pairingRevision: number | undefined
) {
  return JSON.stringify([
    worktreeId,
    normalizeRuntimePathForComparison(root),
    environmentId ?? null,
    pairingRevision ?? null
  ])
}

export function beginWorkspaceEdit(scope: string, affected: AffectedPaths) {
  if (scopesInFlight.has(scope)) {
    throw new Error(t('ideFix.historyBusy', 'Another workspace edit is in progress.'))
  }
  scopesInFlight.set(scope, affected)
  return () => scopesInFlight.delete(scope)
}

export function workspaceEditAffectsPath(affected: AffectedPaths, path: string) {
  if (affected.paths.has(path)) {
    return true
  }
  for (const directory of affected.directoryPaths ?? []) {
    if (isPathInsideOrEqual(directory, path)) {
      return true
    }
  }
  return false
}

export function workspaceEditPathPending(scope: string, path: string) {
  const affected = scopesInFlight.get(scope)
  return affected !== undefined && workspaceEditAffectsPath(affected, path)
}

export function discardWorkspaceEditHistory(ticket: string) {
  const { entries } = useWorkspaceEditHistory.getState()
  const entry = entries.find((item) => item.ticket === ticket)
  if (entry) {
    useWorkspaceEditHistory.setState({ entries: entries.filter((item) => item !== entry) })
    entry.release()
  }
}

export function recordWorkspaceEditHistory(
  details: Omit<HistoryEntry, 'undone' | 'expiresAt'>,
  lifetime: number
) {
  const { entries } = useWorkspaceEditHistory.getState()
  if (entries.some((item) => item.ticket === details.ticket)) {
    return
  }
  const expiresAt = Date.now() + lifetime
  const deadline = setTimeout(() => discardWorkspaceEditHistory(details.ticket), lifetime)
  const entry: HistoryEntry = {
    ...details,
    undone: false,
    expiresAt,
    release: () => {
      clearTimeout(deadline)
      details.release()
    }
  }
  const retained = entries.filter(
    (item) => item.expiresAt > Date.now() && !(item.scope === details.scope && item.undone)
  )
  const next = [...retained, entry].slice(-20)
  useWorkspaceEditHistory.setState({ entries: next })
  for (const item of entries) {
    if (!next.includes(item)) {
      item.release()
    }
  }
}

export function workspaceEditHistoryEntry(
  entries: readonly HistoryEntry[],
  scope: string,
  direction: Direction
) {
  const eligible = (item: HistoryEntry) => item.scope === scope && item.expiresAt > Date.now()
  return direction === 'undo'
    ? entries.findLast((item) => eligible(item) && !item.undone)
    : entries.find((item) => eligible(item) && item.undone)
}

export function workspaceEditHistoryAvailable(
  scope: string,
  direction: Direction,
  ticket?: string
) {
  const entry = workspaceEditHistoryEntry(
    useWorkspaceEditHistory.getState().entries,
    scope,
    direction
  )
  return Boolean(entry && (!ticket || entry.ticket === ticket))
}

export async function restoreWorkspaceEditHistory(
  scope: string,
  direction: Direction,
  ticket?: string
) {
  const entry = workspaceEditHistoryEntry(
    useWorkspaceEditHistory.getState().entries,
    scope,
    direction
  )
  if (!entry || (ticket && entry.ticket !== ticket)) {
    throw new Error(t('ideFix.historyOrder', 'Restore the latest workspace edit first.'))
  }
  await entry.restore(direction)
  useWorkspaceEditHistory.setState(({ entries }) => ({
    entries: entries.map((item) =>
      item === entry ? { ...item, undone: direction === 'undo' } : item
    )
  }))
}
