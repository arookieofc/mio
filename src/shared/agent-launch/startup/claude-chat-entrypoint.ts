import { overlayEnvironmentVariables } from '../../shell/launch/environment-overlay'

export const CLAUDE_ENTRYPOINT_ENV = 'CLAUDE_CODE_ENTRYPOINT'
const MIO_CLAUDE_CHAT_ENTRYPOINT = 'mio'

/** Only structured chats own this identity; other Claude processes retain their CLI default. */
export function withMioClaudeChatEntrypoint(
  env: Readonly<Record<string, string>>,
  platform: NodeJS.Platform
): Record<string, string> {
  return overlayEnvironmentVariables(
    env,
    { [CLAUDE_ENTRYPOINT_ENV]: MIO_CLAUDE_CHAT_ENTRYPOINT },
    platform
  )
}
