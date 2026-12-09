function getHeaderDragNumberAttribute(element: HTMLElement, attribute: string): number | undefined {
  const rawValue = element.getAttribute(attribute)
  if (rawValue === null) {
    return undefined
  }
  const value = Number(rawValue)
  return Number.isFinite(value) ? value : undefined
}

function measureSidebarHeaderDragRect(
  element: HTMLElement,
  container: HTMLElement,
  containerRect: DOMRect,
  sectionEndAttribute: string
): { top: number; bottom: number; sectionBottom: number | undefined } {
  const rect = element.getBoundingClientRect()
  const virtualRow = element.closest<HTMLElement>('[data-worktree-virtual-row]')
  const virtualRowStart = virtualRow
    ? getHeaderDragNumberAttribute(virtualRow, 'data-worktree-virtual-row-start')
    : undefined
  const top =
    virtualRow && virtualRowStart !== undefined
      ? virtualRowStart + rect.top - virtualRow.getBoundingClientRect().top
      : rect.top - containerRect.top + container.scrollTop
  return {
    top,
    bottom: top + rect.height,
    sectionBottom: getHeaderDragNumberAttribute(element, sectionEndAttribute)
  }
}

export type ProjectHeaderDragRect = {
  id: string
  // The row-model index stays stable when virtualized siblings are unmounted.
  headerIndex: number
  top: number
  bottom: number
  sectionBottom?: number
}

export type ProjectHeaderDragGeometry = {
  bucketKey: string
  rootProjectHeaderKeys?: readonly string[]
  rootProjectHeaderHostId?: string
  headerRects: ProjectHeaderDragRect[]
}

export function measureProjectHeaderDragRects(
  container: HTMLElement,
  kind: 'repo' | 'project-group',
  {
    bucketKey,
    rootProjectHeaderKeys,
    rootProjectHeaderHostId
  }: Omit<ProjectHeaderDragGeometry, 'headerRects'>
): ProjectHeaderDragRect[] {
  if (rootProjectHeaderKeys) {
    return measureRootProjectHeaderDragRects(
      container,
      rootProjectHeaderKeys,
      rootProjectHeaderHostId
    )
  }
  const prefix = `data-${kind}-header`
  const containerRect = container.getBoundingClientRect()
  const rects: ProjectHeaderDragRect[] = []
  container.querySelectorAll<HTMLElement>(`[${prefix}-id]`).forEach((element) => {
    const id = element.getAttribute(`${prefix}-id`)
    const elementBucketKey = element.getAttribute(`${prefix}-bucket`)
    const headerIndex = getHeaderDragNumberAttribute(element, `${prefix}-index`)
    if (!id || !elementBucketKey || headerIndex === undefined || elementBucketKey !== bucketKey) {
      return
    }
    rects.push({
      id,
      headerIndex,
      ...measureSidebarHeaderDragRect(element, container, containerRect, `${prefix}-section-end`)
    })
  })
  return rects.sort((left, right) => left.top - right.top)
}

function measureRootProjectHeaderDragRects(
  container: HTMLElement,
  keys: readonly string[],
  hostId?: string
): ProjectHeaderDragRect[] {
  const indexByKey = new Map(keys.map((key, index) => [key, index]))
  const containerRect = container.getBoundingClientRect()
  return [...container.querySelectorAll<HTMLElement>('[data-root-project-header-key]')]
    .flatMap((element) => {
      if (hostId !== undefined && element.dataset.rootProjectHeaderHost !== hostId) {
        return []
      }
      const id = element.dataset.rootProjectHeaderKey
      const headerIndex = id === undefined ? undefined : indexByKey.get(id)
      if (id === undefined || headerIndex === undefined) {
        return []
      }
      return [
        {
          id,
          headerIndex,
          ...measureSidebarHeaderDragRect(
            element,
            container,
            containerRect,
            'data-root-project-header-section-end'
          )
        }
      ]
    })
    .sort((left, right) => left.top - right.top)
}
