import type { HostedReviewItem, TaskItem } from '../mobile-tasks-project-workspace-types'
import type { DetailPayload } from '../mobile-tasks-provider-detail-types'
import { githubTaskKey, sameGitHubTask } from './github-task-identity'

export type MobileTaskMetadataUpdate = {
  title?: string
  body?: string
  addLabels?: string[]
  removeLabels?: string[]
  addAssignees?: string[]
  removeAssignees?: string[]
}

function updatedValues(current: string[], remove: string[] = [], add: string[] = []): string[] {
  return [...new Set([...current.filter((entry) => !remove.includes(entry)), ...add])]
}

export function projectMobileTaskMetadata(
  item: HostedReviewItem,
  updates: MobileTaskMetadataUpdate,
  detail: DetailPayload | null
) {
  const providerDetail = detail?.provider === item.provider ? detail : null
  const labels = updatedValues(
    providerDetail ? providerDetail.labels : item.source.labels,
    updates.removeLabels,
    updates.addLabels
  )
  const assignees = providerDetail
    ? updatedValues(providerDetail.assignees, updates.removeAssignees, updates.addAssignees)
    : undefined
  const title = updates.title?.trim()
  const titlePatch = title ? { title } : {}

  function updateItem<Item extends TaskItem | null>(current: Item): Item {
    const matches =
      item.provider === 'github'
        ? sameGitHubTask(current, item)
        : current?.provider === 'gitlab' && current.source.id === item.source.id
    return current && matches
      ? { ...current, ...titlePatch, source: { ...current.source, ...titlePatch, labels } }
      : current
  }

  function updateDetail(current: DetailPayload | null): DetailPayload | null {
    return current?.provider === item.provider &&
      (item.provider === 'gitlab' ||
        (current.provider === 'github' && current.targetKey === githubTaskKey(item.source)))
      ? {
          ...current,
          labels,
          ...(updates.body !== undefined ? { body: updates.body } : {}),
          ...(assignees ? { assignees } : {})
        }
      : current
  }

  return { updateItem, updateDetail }
}
