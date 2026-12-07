import type { AgentHookSource } from '../../../../shared/agent-hook-listener/transport/agent-hook-relay'
import { buildWindowsAgentHookCurlPostCommand } from '../commands/windows-agent-hook-post-command'
import {
  buildPosixHookPayloadCapture,
  buildPosixHookSpoolLines,
  buildWindowsHookEnvironmentGuardLines
} from './hook-stdin-contract'
import { buildPosixAgentHookPostCommand } from './hook-post-command'

export function buildStandardAgentHookScript(
  source: AgentHookSource,
  target: 'local' | 'posix' = 'local',
  options: {
    prefixes?: { windows?: string[]; posix?: string[] }
    windowsPostCommand?: (source: AgentHookSource) => string
    posixPostCommand?: (source: AgentHookSource) => string[]
  } = {}
): string {
  if (target === 'local' && process.platform === 'win32') {
    return [
      '@echo off',
      'setlocal',
      ...(options.prefixes?.windows ?? []),
      'if defined MIO_AGENT_HOOK_ENDPOINT if exist "%MIO_AGENT_HOOK_ENDPOINT%" call "%MIO_AGENT_HOOK_ENDPOINT%" 2>nul',
      ...buildWindowsHookEnvironmentGuardLines(),
      (options.windowsPostCommand ?? buildWindowsAgentHookCurlPostCommand)(source),
      'exit /b 0',
      ''
    ].join('\r\n')
  }

  return [
    '#!/bin/sh',
    ...(options.prefixes?.posix ?? []),
    ...buildPosixHookPayloadCapture(),
    ...buildPosixHookSpoolLines(source),
    'if [ -n "$MIO_AGENT_HOOK_ENDPOINT" ] && [ -r "$MIO_AGENT_HOOK_ENDPOINT" ]; then',
    '  . "$MIO_AGENT_HOOK_ENDPOINT" 2>/dev/null || :',
    'fi',
    'if [ -z "$MIO_AGENT_HOOK_PORT" ] || [ -z "$MIO_AGENT_HOOK_TOKEN" ] || [ -z "$MIO_PANE_KEY" ]; then',
    '  spool_hook_event',
    '  exit 0',
    'fi',
    ...(options.posixPostCommand ?? buildPosixAgentHookPostCommand)(source).map(
      (line, index, lines) =>
        index === lines.length - 1 ? `${line} >/dev/null 2>&1 || spool_hook_event` : line
    ),
    'exit 0',
    ''
  ].join('\n')
}
