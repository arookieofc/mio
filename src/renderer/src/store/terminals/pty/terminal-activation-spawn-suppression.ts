import type { TerminalLayoutSnapshot } from '../../../../../shared/workspace-layout/terminal-tab-types'
import { countTerminalLayoutLeaves } from '../../../../../shared/workspace-layout/terminal-topology/terminal-pane-tree'

export function getTerminalActivationSpawnSuppression(
  layout: TerminalLayoutSnapshot | undefined
): true | number {
  const paneCount = Math.max(
    1,
    countTerminalLayoutLeaves(layout?.root),
    Object.keys(layout?.ptyIdsByLeafId ?? {}).length
  )
  return paneCount === 1 ? true : paneCount
}
