import { MIO_AGENT_SESSION_ID_ENV } from '../../../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { CLAUDE_HOOK_PLUGIN_DIR_ENV } from '../../../../shared/agent-hook-listener/providers/claude/claude-hook-plugin'
import { MIO_STRUCTURED_SESSION_ENV } from '../../../../shared/agent-launch/environment/structured-session-marker'
import {
  MIO_SCRUB_SAFE_LAUNCH_ENV,
  MIO_SCRUB_SAFE_PANE_ENV
} from '../../../../shared/agent-hook-listener/transport/agent-hook-scrub-safe-env'

export const AGENT_HOOK_RUNTIME_ENV_KEYS = [
  'MIO_AGENT_HOOK_PORT',
  'MIO_AGENT_HOOK_TOKEN',
  'MIO_AGENT_HOOK_ENV',
  'MIO_AGENT_HOOK_VERSION',
  'MIO_AGENT_HOOK_TRANSPORT',
  'MIO_AGENT_HOOK_ENDPOINT',
  CLAUDE_HOOK_PLUGIN_DIR_ENV,
  // Remove the reverted inherited path still present in older PTYs (#2778).
  'MIO_CLAUDE_AGENT_STATUS_SETTINGS'
] as const

export const AGENT_PANE_HOOK_ENV_KEYS = [
  'MIO_PANE_KEY',
  'MIO_TAB_ID',
  'MIO_WORKTREE_ID',
  'MIO_AGENT_LAUNCH_TOKEN',
  MIO_SCRUB_SAFE_PANE_ENV,
  MIO_SCRUB_SAFE_LAUNCH_ENV,
  ...AGENT_HOOK_RUNTIME_ENV_KEYS
] as const

// Inherited structured-session IDs would make every pane claim the parent orchestration caller.
export const MIO_AGENT_SESSION_CALLER_ENV_KEYS = [
  MIO_AGENT_SESSION_ID_ENV,
  MIO_STRUCTURED_SESSION_ENV
] as const
