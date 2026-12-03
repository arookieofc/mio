/** Mio's Claude status hooks as a plugin folder, for a Claude whose config folder Mio never hooked. */
export const CLAUDE_HOOK_PLUGIN_DIR_ENV = 'MIO_CLAUDE_HOOK_PLUGIN_DIR'

export const CLAUDE_HOOK_PLUGIN_NAME = 'mio-status-hooks'

// Base64 of the fixed `$ProgressPreference='SilentlyContinue'; ` lead every Mio -EncodedCommand hook starts with.
const MIO_ENCODED_HOOK_LEAD =
  'JABQAHIAbwBnAHIAZQBzAHMAUAByAGUAZgBlAHIAZQBuAGMAZQA9ACcAUwBpAGwAZQBuAHQAbAB5AEMAbwBuAHQAaQBuAHUAZQAnADsA'

/** Matches any Mio-managed hook command in a settings file: script paths with either separator (JSON-escaped), the native .exe, encoded PowerShell. */
export const CLAUDE_MANAGED_HOOK_COMMAND_PATTERN = String.raw`\.mio.{1,2}agent-hooks|mio-agent-hook\.exe|-EncodedCommand ${MIO_ENCODED_HOOK_LEAD}`
