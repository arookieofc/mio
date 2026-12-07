import type { AgentHookSource } from '../../../../shared/agent-hook-listener/transport/agent-hook-relay'
import { MIO_HOOK_RAW_JSON_TRANSPORT } from '../../../../shared/agent-hook-listener/configuration/agent-hook-types'
import { AGENT_HOOK_METADATA_CACHE_DIR } from '../../../../shared/agent-hook-listener/transport/agent-hook-spool'

// Older curl needs C numeric parsing; keep the parent script's UTF-8 locale unchanged.
export function posixCurlCommand(curlCommand = 'curl'): string {
  return `LC_ALL= LC_NUMERIC=C ${curlCommand}`
}

export function buildPosixFormAgentHookPostCommand(source: AgentHookSource): string[] {
  return [
    `printf '%s' "$payload" | ${posixCurlCommand()} -sS -X POST "http://127.0.0.1:\${MIO_AGENT_HOOK_PORT}/hook/${source}" \\`,
    '  --connect-timeout 0.5 --max-time 1.5 \\',
    '  -H "Content-Type: application/x-www-form-urlencoded" \\',
    '  -H "X-Mio-Agent-Hook-Token: ${MIO_AGENT_HOOK_TOKEN}" \\',
    '  --data-urlencode "paneKey=${MIO_PANE_KEY}" \\',
    '  --data-urlencode "tabId=${MIO_TAB_ID}" \\',
    '  --data-urlencode "launchToken=${MIO_AGENT_LAUNCH_TOKEN}" \\',
    '  --data-urlencode "worktreeId=${MIO_WORKTREE_ID}" \\',
    '  --data-urlencode "env=${MIO_AGENT_HOOK_ENV}" \\',
    '  --data-urlencode "version=${MIO_AGENT_HOOK_VERSION}" \\',
    '  --data-urlencode "payload@-"'
  ]
}

const PACK_HOOK_METADATA = `printf '%s\\037%s\\037%s\\037%s\\037%s\\037%s' "$MIO_PANE_KEY" "$MIO_TAB_ID" "$MIO_AGENT_LAUNCH_TOKEN" "$MIO_WORKTREE_ID" "$MIO_AGENT_HOOK_ENV" "$MIO_AGENT_HOOK_VERSION" | base64 | tr -d '\\n'`

/** Defines the pane's file in the endpoint's metadata cache: `mio_hook_cache_file` names it,
 *  `mio_hook_cache_read` reads its two lines (packed header, agent process) and `mio_hook_cache_write`
 *  replaces it; and `mio_hook_pack_metadata`, which reuses the packed header while every input matches. */
export function buildPosixHookMetadataCacheLines(): string[] {
  return [
    'mio_hook_cache_file() {',
    '  mio_hook_cache_path=',
    // A stale variable must not create state for an absent Mio installation.
    '  [ -r "${MIO_AGENT_HOOK_ENDPOINT:-}" ] || return 1',
    '  mio_hook_cache_id=$MIO_PANE_KEY',
    // Name it like the spool file, which may sit on a Windows drive under WSL.
    '  while :; do case "$mio_hook_cache_id" in *[/:]*) mio_hook_cache_id="${mio_hook_cache_id%%[/:]*}_${mio_hook_cache_id#*[/:]}" ;; *) break ;; esac; done',
    `  mio_hook_cache_path="\${MIO_AGENT_HOOK_ENDPOINT%/*}/${AGENT_HOOK_METADATA_CACHE_DIR}/pane-$mio_hook_cache_id"`,
    '}',
    // Older scripts read only the first line, and rewrite the file without the second.
    'mio_hook_cache_read() {',
    '  mio_hook_cache_line= mio_hook_cache_agent=',
    '  [ -r "$mio_hook_cache_path" ] || return 0',
    '  { IFS= read -r mio_hook_cache_line; IFS= read -r mio_hook_cache_agent; } 2>/dev/null < "$mio_hook_cache_path"',
    '}',
    'mio_hook_cache_write() {',
    '  [ -d "${1%/*}" ] || mkdir -m 700 "${1%/*}" 2>/dev/null || return 0',
    // Rename so a concurrent event never reads half a line; a failed write must not leave the old lines.
    // `true`, not `:`: a failed redirect on a special builtin exits a POSIX shell.
    `  printf '%s\\n' "$2" \${3:+"$3"} 2>/dev/null > "$1.$$" && mv -f "$1.$$" "$1" 2>/dev/null || { true 2>/dev/null > "$1"; [ ! -e "$1.$$" ] || rm -f "$1.$$" 2>/dev/null; }`,
    '}',
    'mio_hook_pack_metadata() {',
    // Length prefixes keep different inputs from forming the same key.
    '  mio_hook_meta_key="${#MIO_PANE_KEY}:$MIO_PANE_KEY ${#MIO_TAB_ID}:$MIO_TAB_ID ${#MIO_AGENT_LAUNCH_TOKEN}:$MIO_AGENT_LAUNCH_TOKEN ${#MIO_WORKTREE_ID}:$MIO_WORKTREE_ID ${#MIO_AGENT_HOOK_ENV}:$MIO_AGENT_HOOK_ENV ${#MIO_AGENT_HOOK_VERSION}:$MIO_AGENT_HOOK_VERSION"',
    '  mio_hook_meta_file= mio_hook_cache_agent=',
    '  if mio_hook_cache_file; then',
    '    mio_hook_meta_file=$mio_hook_cache_path',
    '    mio_hook_cache_read',
    '    mio_hook_metadata=${mio_hook_cache_line%% *}',
    '    [ -z "$mio_hook_metadata" ] || [ "${mio_hook_cache_line#* }" != "$mio_hook_meta_key" ] || return 0',
    '  fi',
    `  mio_hook_metadata=$(${PACK_HOOK_METADATA}) && [ -n "$mio_hook_metadata" ] || return 1`,
    '  [ -z "$mio_hook_meta_file" ] || mio_hook_cache_write "$mio_hook_meta_file" "$mio_hook_metadata $mio_hook_meta_key" "$mio_hook_cache_agent"',
    '  return 0',
    '}'
  ]
}

type PosixAgentHookPostOptions = {
  curlCommand?: string
  indent?: string
  decisionHeaderVar?: string
  /** Take the header from `buildPosixHookMetadataCacheLines` instead of packing it every event. */
  cachedMetadata?: boolean
}

export function buildPosixAgentHookPostCommand(
  source: AgentHookSource,
  options: PosixAgentHookPostOptions = {}
): string[] {
  const curlCommand = posixCurlCommand(options.curlCommand ?? 'curl')
  const indent = options.indent ?? '  '
  // Only Claude's and Codex's scripts capture this; the host checks the attachment before trusting it.
  const tmux = source === 'claude' || source === 'codex'
  // Names the decision format the script prints; absent, Mio never waits on plugins.
  const decision = options.decisionHeaderVar
    ? [`  ${indent}-H "X-Mio-Hook-Decision: \${${options.decisionHeaderVar}:-}" \\`]
    : []
  const url = `"http://127.0.0.1:\${MIO_AGENT_HOOK_PORT}/hook/${source}"`
  const packMetadata = options.cachedMetadata
    ? ['  mio_hook_pack_metadata && \\']
    : [`  mio_hook_metadata=$(${PACK_HOOK_METADATA}) && \\`, '  [ -n "$mio_hook_metadata" ] && \\']
  return [
    `if [ "\${MIO_AGENT_HOOK_TRANSPORT:-}" = "${MIO_HOOK_RAW_JSON_TRANSPORT}" ] && command -v base64 >/dev/null 2>&1 && command -v tr >/dev/null 2>&1; then`,
    ...packMetadata,
    `  printf '%s' "$payload" | ${curlCommand} -sS -X POST ${url} \\`,
    `  ${indent}--connect-timeout "\${connect_timeout:-0.5}" --max-time "\${max_time:-1.5}" \\`,
    `  ${indent}--noproxy "127.0.0.1" \\`,
    `  ${indent}-H "Content-Type: application/json" \\`,
    `  ${indent}-H "X-Mio-Agent-Hook-Token: \${MIO_AGENT_HOOK_TOKEN}" \\`,
    `  ${indent}-H "X-Mio-Agent-Hook-Meta-Encoding: base64" \\`,
    `  ${indent}-H "X-Mio-Agent-Hook-Meta: \${mio_hook_metadata}" \\`,
    `  ${indent}-H "X-Mio-Agent-Process: \${mio_agent_process:-}" \\`,
    ...(tmux ? [`  ${indent}-H "X-Mio-Tmux-Pane: \${mio_tmux_pane:-}" \\`] : []),
    ...decision,
    `  ${indent}--data-binary @-`,
    'else',
    `  printf '%s' "$payload" | ${curlCommand} -sS -X POST ${url} \\`,
    `  ${indent}--connect-timeout "\${connect_timeout:-0.5}" --max-time "\${max_time:-1.5}" \\`,
    `  ${indent}--noproxy "127.0.0.1" \\`,
    `  ${indent}-H "Content-Type: application/x-www-form-urlencoded" \\`,
    `  ${indent}-H "X-Mio-Agent-Hook-Token: \${MIO_AGENT_HOOK_TOKEN}" \\`,
    ...decision,
    `  ${indent}--data-urlencode "paneKey=\${MIO_PANE_KEY}" \\`,
    `  ${indent}--data-urlencode "tabId=\${MIO_TAB_ID}" \\`,
    `  ${indent}--data-urlencode "launchToken=\${MIO_AGENT_LAUNCH_TOKEN}" \\`,
    `  ${indent}--data-urlencode "worktreeId=\${MIO_WORKTREE_ID}" \\`,
    `  ${indent}--data-urlencode "env=\${MIO_AGENT_HOOK_ENV}" \\`,
    `  ${indent}--data-urlencode "version=\${MIO_AGENT_HOOK_VERSION}" \\`,
    `  ${indent}--data-urlencode "agentProcess=\${mio_agent_process:-}" \\`,
    ...(tmux ? [`  ${indent}--data-urlencode "tmuxPane=\${mio_tmux_pane:-}" \\`] : []),
    `  ${indent}--data-urlencode "payload@-"`,
    'fi'
  ]
}
