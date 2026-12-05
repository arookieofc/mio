import type { GitHistoryResult } from '../../../../../shared/git/history/git-history-types'
import { translate } from '@/i18n/i18n'

export async function readGitGraphHistoryPages({
  previous,
  append,
  readPage,
  current,
  selectedId,
  revealId,
  revealCurrent
}: {
  previous: GitHistoryResult | undefined
  append: boolean
  readPage: (skip: number, token?: string) => Promise<GitHistoryResult>
  current: () => boolean
  selectedId: () => string | undefined
  revealId?: string
  revealCurrent: () => boolean
}): Promise<GitHistoryResult | undefined> {
  const targetDepth = previous?.items.length ?? 0
  let accumulated = append ? previous : undefined
  let items = [...(accumulated?.items ?? [])]
  let ids = new Set(items.map((item) => item.id))
  let recovered = false

  do {
    const page = await readPage(items.length, accumulated?.historyToken)
    if (!current()) {
      return undefined
    }
    if (page.historyChanged) {
      if (recovered) {
        throw new Error(
          translate(
            'gitGraph.historyChanged',
            'History changed again. Refresh the Git Graph to try again.'
          )
        )
      }
      recovered = true
      accumulated = undefined
      items = []
      ids = new Set()
      continue
    }

    const count = items.length
    for (const item of page.items) {
      if (!ids.has(item.id)) {
        ids.add(item.id)
        items.push(item)
      }
    }
    accumulated = { ...page, items }
    if (
      (!revealId &&
        items.length >= targetDepth &&
        (count >= targetDepth || ids.has(selectedId() ?? ''))) ||
      (revealId && (!revealCurrent() || ids.has(revealId))) ||
      !page.hasMore ||
      items.length === count
    ) {
      break
    }
  } while (current())

  // Keep the identity of a stalled page so automatic paging cannot retry it.
  const stalled = append && !recovered && accumulated?.hasMore && items.length === targetDepth
  return stalled ? previous : (accumulated ?? previous)
}
