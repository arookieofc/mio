import type { AgentHookSource } from '../../../../shared/agent-hook-listener/transport/agent-hook-relay'

/** Extra form lines precede payload@- and must end with ` ^`. */
export function buildWindowsAgentHookPostCommand(
  source: AgentHookSource,
  extraFormLines: readonly string[] = []
): string {
  // Avoid PowerShell startup; qualify curl to prevent repo-local payload interception.
  return [
    `"%SystemRoot%\\System32\\curl.exe" -sS -X POST "http://127.0.0.1:%MIO_AGENT_HOOK_PORT%/hook/${source}" ^`,
    '  --connect-timeout 0.5 --max-time 1.5 ^',
    '  -H "Content-Type: application/x-www-form-urlencoded" ^',
    '  -H "X-Mio-Agent-Hook-Token: %MIO_AGENT_HOOK_TOKEN%" ^',
    '  --data-urlencode "paneKey=%MIO_PANE_KEY%" ^',
    '  --data-urlencode "tabId=%MIO_TAB_ID%" ^',
    '  --data-urlencode "launchToken=%MIO_AGENT_LAUNCH_TOKEN%" ^',
    '  --data-urlencode "worktreeId=%MIO_WORKTREE_ID%" ^',
    '  --data-urlencode "env=%MIO_AGENT_HOOK_ENV%" ^',
    '  --data-urlencode "version=%MIO_AGENT_HOOK_VERSION%" ^',
    ...extraFormLines,
    '  --data-urlencode "payload@-" >nul 2>nul'
  ].join('\r\n')
}

// curl.exe avoids PowerShell startup and code-page corruption of UTF-8 payloads.
export function buildWindowsAgentHookCurlPostCommand(source: AgentHookSource): string {
  return [
    '"%SystemRoot%\\System32\\curl.exe" -sS -X POST',
    `"http://127.0.0.1:%MIO_AGENT_HOOK_PORT%/hook/${source}"`,
    '--connect-timeout 0.5 --max-time 1.5',
    '-H "Content-Type: application/x-www-form-urlencoded"',
    '-H "X-Mio-Agent-Hook-Token: %MIO_AGENT_HOOK_TOKEN%"',
    '--data-urlencode "paneKey=%MIO_PANE_KEY%"',
    '--data-urlencode "tabId=%MIO_TAB_ID%"',
    '--data-urlencode "launchToken=%MIO_AGENT_LAUNCH_TOKEN%"',
    '--data-urlencode "worktreeId=%MIO_WORKTREE_ID%"',
    '--data-urlencode "env=%MIO_AGENT_HOOK_ENV%"',
    '--data-urlencode "version=%MIO_AGENT_HOOK_VERSION%"',
    '--data-urlencode "payload@-"',
    '>nul 2>&1'
  ].join(' ')
}
