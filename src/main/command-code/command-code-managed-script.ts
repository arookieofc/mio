import { posixCurlCommand } from '../agent-hooks/installation/scripts/hook-post-command'
import { MIO_AGENT_HOOKS_DISABLED_ENV } from '../../shared/agent-hook-listener/transport/agent-hook-suppression-env'
import { buildPosixScrubSafeEnvRestoreLines } from '../../shared/agent-hook-listener/transport/agent-hook-scrub-safe-env'
import { buildWindowsAgentHookPostCommand } from '../agent-hooks/installation/commands/windows-agent-hook-post-command'
import {
  buildPosixHookPayloadCapture,
  buildPosixHookSpoolLines,
  buildWindowsHookEnvironmentGuardLines
} from '../agent-hooks/installation/scripts/hook-stdin-contract'

export type CommandCodeManagedScriptTarget = 'local' | 'posix'

export function buildCommandCodeManagedScript(
  target: CommandCodeManagedScriptTarget = 'local'
): string {
  if (target === 'local' && process.platform === 'win32') {
    return [
      '@echo off',
      'setlocal',
      `if "%${MIO_AGENT_HOOKS_DISABLED_ENV}%"=="1" exit /b 0`,
      'if "%MIO_AGENT_HOOK_PORT%"=="" if defined MIO_AGENT_HOOK_ENDPOINT if exist "%MIO_AGENT_HOOK_ENDPOINT%" call "%MIO_AGENT_HOOK_ENDPOINT%" 2>nul',
      'if "%MIO_AGENT_HOOK_TOKEN%"=="" if not "%MIO_AGENT_HOOK_PORT%"=="" call :sourceEndpointByPort',
      ...buildWindowsHookEnvironmentGuardLines(),
      buildWindowsAgentHookPostCommand('command-code'),
      'exit /b 0',
      ':sourceEndpointByPort',
      'if not defined APPDATA exit /b 0',
      'if exist "%APPDATA%\\mio-dev\\agent-hooks" for /r "%APPDATA%\\mio-dev\\agent-hooks" %%F in (endpoint.cmd) do call :maybeSourceEndpoint "%%~fF"',
      // Per-worktree `pnpm dev` profiles live one level down; FOR /R cannot take a FOR variable as its root.
      'if "%MIO_AGENT_HOOK_TOKEN%"=="" if exist "%APPDATA%\\mio-dev-wt" for /d %%P in ("%APPDATA%\\mio-dev-wt\\*") do call :scanEndpointDir "%%~fP\\agent-hooks"',
      'if "%MIO_AGENT_HOOK_TOKEN%"=="" if exist "%APPDATA%\\mio\\agent-hooks" for /r "%APPDATA%\\mio\\agent-hooks" %%F in (endpoint.cmd) do call :maybeSourceEndpoint "%%~fF"',
      'exit /b 0',
      ':scanEndpointDir',
      'if not "%MIO_AGENT_HOOK_TOKEN%"=="" exit /b 0',
      'if exist "%~1" for /r "%~1" %%F in (endpoint.cmd) do call :maybeSourceEndpoint "%%~fF"',
      'exit /b 0',
      ':maybeSourceEndpoint',
      'if not "%MIO_AGENT_HOOK_TOKEN%"=="" exit /b 0',
      'for /f "tokens=2 delims==" %%P in (\'findstr /b /c:"set MIO_AGENT_HOOK_PORT=" "%~1" 2^>nul\') do if "%%P"=="%MIO_AGENT_HOOK_PORT%" call "%~1" 2>nul',
      'exit /b 0',
      ''
    ].join('\r\n')
  }

  return [
    '#!/bin/sh',
    // Command Code strips TOKEN-named variables from hook env; pane identity survives.
    ...buildPosixScrubSafeEnvRestoreLines(),
    ...buildPosixHookPayloadCapture(),
    `if [ "\${${MIO_AGENT_HOOKS_DISABLED_ENV}:-}" = 1 ]; then exit 0; fi`,
    ...buildPosixHookSpoolLines('command-code'),
    '__mio_read_ancestor_var() {',
    '  __mio_name="$1"',
    '  __mio_pid="${PPID:-}"',
    '  while [ -n "$__mio_pid" ] && [ "$__mio_pid" != "0" ] && [ "$__mio_pid" != "1" ]; do',
    '    __mio_env=""',
    '    if [ -r "/proc/$__mio_pid/environ" ]; then',
    '      __mio_env=$(tr "\\000" "\\n" < "/proc/$__mio_pid/environ" 2>/dev/null)',
    '    fi',
    '    if [ -z "$__mio_env" ]; then',
    '      __mio_env=$(ps eww -p "$__mio_pid" -o command= 2>/dev/null | tr " " "\\n")',
    '    fi',
    // A scrubbed hook may recover identity, but must never cross a background launch.
    `    if printf '%s\\n' "$__mio_env" | grep -qx '${MIO_AGENT_HOOKS_DISABLED_ENV}=1'; then return 1; fi`,
    '    __mio_value=$(printf "%s\\n" "$__mio_env" | sed -n "s/^${__mio_name}=//p" | head -n 1)',
    '    if [ -n "$__mio_value" ]; then',
    '      printf "%s\\n" "$__mio_value"',
    '      return 0',
    '    fi',
    '    __mio_pid=$(ps -o ppid= -p "$__mio_pid" 2>/dev/null | tr -d " ")',
    '  done',
    '  return 1',
    '}',
    '__mio_fill_token_from_ancestor() {',
    '  __mio_value=$(__mio_read_ancestor_var MIO_AGENT_HOOK_TOKEN) || return 0',
    '  [ -n "$__mio_value" ] && export "MIO_AGENT_HOOK_TOKEN=$__mio_value"',
    '}',
    '__mio_endpoint_value() {',
    '  __mio_endpoint_name="$1"',
    '  __mio_endpoint_path="$2"',
    '  sed -n "s/^${__mio_endpoint_name}=//p" "$__mio_endpoint_path" 2>/dev/null | head -n 1',
    '}',
    '__mio_fill_from_endpoint_file() {',
    '  __mio_endpoint_path="$1"',
    '  [ -r "$__mio_endpoint_path" ] || return 0',
    '  __mio_endpoint_port=$(__mio_endpoint_value MIO_AGENT_HOOK_PORT "$__mio_endpoint_path")',
    '  if [ -n "${MIO_AGENT_HOOK_PORT:-}" ] && [ -n "$__mio_endpoint_port" ] && [ "$__mio_endpoint_port" != "$MIO_AGENT_HOOK_PORT" ]; then',
    '    return 0',
    '  fi',
    '  for __mio_endpoint_name in MIO_AGENT_HOOK_PORT MIO_AGENT_HOOK_TOKEN MIO_AGENT_HOOK_ENV MIO_AGENT_HOOK_VERSION; do',
    '    eval "__mio_current=\\${$__mio_endpoint_name:-}"',
    '    [ -z "$__mio_current" ] || continue',
    '    __mio_endpoint_value=$(__mio_endpoint_value "$__mio_endpoint_name" "$__mio_endpoint_path")',
    '    [ -n "$__mio_endpoint_value" ] && export "$__mio_endpoint_name=$__mio_endpoint_value"',
    '  done',
    '}',
    'if [ -n "$MIO_AGENT_HOOK_ENDPOINT" ] && [ -r "$MIO_AGENT_HOOK_ENDPOINT" ]; then',
    '  __mio_fill_from_endpoint_file "$MIO_AGENT_HOOK_ENDPOINT"',
    'fi',
    '# Recover stripped token metadata by matching the preserved loopback port.',
    'if [ -z "$MIO_AGENT_HOOK_TOKEN" ] && [ -n "$MIO_AGENT_HOOK_PORT" ]; then',
    '  for endpoint in \\',
    '    "$HOME/Library/Application Support/mio-dev/agent-hooks"/*/endpoint.env \\',
    '    "$HOME/Library/Application Support/mio-dev/agent-hooks/endpoint.env" \\',
    '    "${XDG_CONFIG_HOME:-$HOME/.config}/mio-dev/agent-hooks"/*/endpoint.env \\',
    '    "${XDG_CONFIG_HOME:-$HOME/.config}/mio-dev/agent-hooks/endpoint.env" \\',
    '    "$HOME/Library/Application Support/mio-dev-wt"/*/agent-hooks/*/endpoint.env \\',
    '    "${XDG_CONFIG_HOME:-$HOME/.config}/mio-dev-wt"/*/agent-hooks/*/endpoint.env \\',
    '    "$HOME/Library/Application Support/mio/agent-hooks/endpoint.env" \\',
    '    "${XDG_CONFIG_HOME:-$HOME/.config}/mio/agent-hooks/endpoint.env"; do',
    '    [ -r "$endpoint" ] || continue',
    '    endpoint_port=$(sed -n "s/^MIO_AGENT_HOOK_PORT=//p" "$endpoint" | head -n 1)',
    '    if [ "$endpoint_port" = "$MIO_AGENT_HOOK_PORT" ]; then',
    '      __mio_fill_from_endpoint_file "$endpoint"',
    '      break',
    '    fi',
    '  done',
    'fi',
    // Last resort for hosts without an endpoint file: read only the token from the parent TUI.
    'if [ -z "$MIO_AGENT_HOOK_TOKEN" ] && [ -n "$MIO_PANE_KEY" ] && [ -n "$MIO_AGENT_HOOK_PORT" ]; then',
    '  __mio_fill_token_from_ancestor',
    'fi',
    'if [ -z "$MIO_AGENT_HOOK_PORT" ] || [ -z "$MIO_AGENT_HOOK_TOKEN" ] || [ -z "$MIO_PANE_KEY" ]; then',
    '  spool_hook_event',
    '  exit 0',
    'fi',
    // Bound stalled posts and pipe large payloads through stdin to avoid EDR command-line false positives.
    `printf '%s' "$payload" | ${posixCurlCommand()} -sS -X POST "http://127.0.0.1:\${MIO_AGENT_HOOK_PORT}/hook/command-code" \\`,
    '  --connect-timeout 0.5 --max-time 1.5 \\',
    '  -H "Content-Type: application/x-www-form-urlencoded" \\',
    '  -H "X-Mio-Agent-Hook-Token: ${MIO_AGENT_HOOK_TOKEN}" \\',
    '  --data-urlencode "paneKey=${MIO_PANE_KEY}" \\',
    '  --data-urlencode "tabId=${MIO_TAB_ID}" \\',
    '  --data-urlencode "launchToken=${MIO_AGENT_LAUNCH_TOKEN}" \\',
    '  --data-urlencode "worktreeId=${MIO_WORKTREE_ID}" \\',
    '  --data-urlencode "env=${MIO_AGENT_HOOK_ENV}" \\',
    '  --data-urlencode "version=${MIO_AGENT_HOOK_VERSION}" \\',
    '  --data-urlencode "payload@-" >/dev/null 2>&1 || spool_hook_event',
    'exit 0',
    ''
  ].join('\n')
}
