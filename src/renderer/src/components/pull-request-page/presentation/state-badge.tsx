import { getWorkItemStateTone } from '@/components/github/work-item-state-badge'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'

export function getStateTone(item: GitHubWorkItem): string {
  return getWorkItemStateTone(item, 'destructive')
}
