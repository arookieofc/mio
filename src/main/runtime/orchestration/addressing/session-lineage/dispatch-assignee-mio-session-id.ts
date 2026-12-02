import {
  parseMioSessionAddress,
  type MioSessionId
} from '../../../../../shared/agent-session/identity/mio-session-address'
import { structuredWorkerMioSessionIdForIncarnation } from '../../terminal-authority/structured-sessions/structured-worker-identity'
import { canonicalMioSessionId } from './canonical-mio-session-id'

/** Resolve structured incarnations or chat addresses to bare session ids; PTYs have none. */
export function dispatchAssigneeMioSessionId(assignee: {
  handle: string
  processIncarnation: string | null | undefined
}): MioSessionId | null {
  const mioSessionId =
    structuredWorkerMioSessionIdForIncarnation(assignee.processIncarnation) ??
    parseMioSessionAddress(assignee.handle)
  return mioSessionId === null ? null : canonicalMioSessionId(mioSessionId)
}
