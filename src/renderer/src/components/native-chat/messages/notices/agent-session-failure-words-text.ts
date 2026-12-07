// Translate shared failure sentence pieces whole with shared English fallbacks to keep host and desktop wording aligned.

import { translate } from '@/i18n/i18n'
import {
  AGENT_SESSION_FAILURE_COPY as COPY,
  type AgentSessionFailureCopyId,
  type AgentSessionFailureCopyValues,
  type AgentSessionFailureSay
} from '../../../../../../shared/agent-session/failures/agent-session-failure-copy'

const WRITE_NOTICE_PIECES: ReadonlySet<string> = new Set([
  'terminalAgentHoldsChat',
  'quitTerminalAgent',
  'startNewChat',
  'backgroundTasksRunning',
  'waitForBackgroundTasks',
  'agentStarting',
  'waitForStart',
  'agentStillWorking'
])
const VALUE_PIECES_WITHOUT_SLOTS: ReadonlySet<string> = new Set([
  'claudeManagedNotSignedIn',
  'codexManagedNotSignedIn',
  'antigravityNotSignedIn',
  'antigravitySystemNotSignedIn',
  'selectedModel',
  'usageLimitWindowSession',
  'usageLimitWindowWeekly',
  'usageLimitWindowWeeklyModel',
  'usageLimitWindowCredits',
  'usageLimitSendAfterReset'
])

type Piece = (values: AgentSessionFailureCopyValues) => string
type Pieces = Record<AgentSessionFailureCopyId, Piece>

function isFailureCopyId(id: string): id is AgentSessionFailureCopyId {
  return Object.hasOwn(COPY, id)
}

function isPieces(copy: Record<string, Piece>): copy is Pieces {
  return Object.keys(COPY).every((id) => typeof copy[id] === 'function')
}

const pieces = Object.fromEntries(
  Object.keys(COPY)
    .filter(isFailureCopyId)
    .map((id): [AgentSessionFailureCopyId, Piece] => [
      id,
      (values) => {
        const fallback = COPY[id]
        const withValues = fallback.includes('{{') || VALUE_PIECES_WITHOUT_SLOTS.has(id)
        if (WRITE_NOTICE_PIECES.has(id)) {
          return withValues
            ? translate(`components.native-chat.writeNotice.${id}`, fallback, values)
            : translate(`components.native-chat.writeNotice.${id}`, fallback)
        }
        return withValues
          ? translate(`components.native-chat.failureWords.${id}`, fallback, values)
          : translate(`components.native-chat.failureWords.${id}`, fallback)
      }
    ])
)

if (!isPieces(pieces)) {
  throw new Error('Agent session failure copy is incomplete.')
}

const PIECES: Pieces = pieces

export const sayAgentSessionFailureTranslated: AgentSessionFailureSay = (id, values = {}) =>
  PIECES[id](values)
