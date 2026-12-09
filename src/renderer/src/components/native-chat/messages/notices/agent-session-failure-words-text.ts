// Translate shared failure sentence pieces whole with shared English fallbacks to keep host and desktop wording aligned.

import { translate } from '@/i18n/i18n'
import {
  AGENT_SESSION_FAILURE_COPY as COPY,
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

export const sayAgentSessionFailureTranslated: AgentSessionFailureSay = (id, values = {}) => {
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
