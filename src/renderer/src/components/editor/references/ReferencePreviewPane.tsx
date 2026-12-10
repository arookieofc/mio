import { useCallback } from 'react'
import type { CodeLocation } from '@/store/code-intelligence/code-intelligence-types'
import type { WorkspaceReferenceSearch } from '@/store/code-intelligence/workspace-reference-search'
import { SourceLocationPreview } from '../code-intelligence/SourceLocationPreview'
import {
  isWorkspacePanelCurrent,
  type WorkspacePanelRequest
} from '../workspace-panel/workspace-panel-state'

export function ReferencePreviewPane({
  search,
  request,
  location,
  open
}: {
  search: WorkspaceReferenceSearch
  request: WorkspacePanelRequest
  location: CodeLocation
  open: () => void
}) {
  const isCurrent = useCallback(() => isWorkspacePanelCurrent(request), [request])
  return (
    <SourceLocationPreview
      workspace={search.workspace}
      pairingRevision={search.owner.pairingRevision}
      isCurrent={isCurrent}
      location={location}
      word={search.word}
      open={open}
      className="@lg/references:border-t-0 @lg/references:border-l"
    />
  )
}
