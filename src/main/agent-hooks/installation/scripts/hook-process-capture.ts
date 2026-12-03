/** Capture before Mio inserts its managed-script shell. */
export const HOOK_PARENT_CAPTURE = 'MIO_HOOK_AGENT_PID="${PPID:-}"; export MIO_HOOK_AGENT_PID; '

const DARWIN_PS_CAPTURE = [
  '    mio_agent_cmdline=$(exec /bin/ps -p "$mio_agent_pid" -o ppid=,args= 2>/dev/null)',
  '    mio_agent_cmdline=${mio_agent_cmdline#"${mio_agent_cmdline%%[! ]*}"}',
  '    mio_agent_ppid=${mio_agent_cmdline%% *}',
  '    mio_agent_cmdline=${mio_agent_cmdline#* }',
  '    mio_agent_cmdline=${mio_agent_cmdline#"${mio_agent_cmdline%%[! ]*}"}',
  // Match the shell on argv[0] only: an agent's prompt in its args can quote this wrapper.
  '    case "${mio_agent_cmdline%% *}" in sh|*/sh|dash|*/dash|bash|*/bash|zsh|*/zsh)',
  '      case "$mio_agent_cmdline" in *MIO_HOOK_AGENT_PID=*)',
  '        case "$mio_agent_ppid" in ""|0|1|*[!0-9]*) ;; *) mio_agent_pid=$mio_agent_ppid ;; esac ;; esac ;; esac',
  // Match the host probe's timezone when comparing local-time lstart strings.
  '    mio_agent_start=$(TZ=UTC0 LC_ALL=C exec /bin/ps -p "$mio_agent_pid" -o lstart= 2>/dev/null)',
  '    mio_agent_start=${mio_agent_start#"${mio_agent_start%%[! ]*}"}',
  '    mio_agent_start=${mio_agent_start%"${mio_agent_start##*[! ]}"}',
  '    [ -z "$mio_agent_start" ] || mio_agent_process="{\\"pid\\":$mio_agent_pid,\\"platform\\":\\"darwin\\",\\"startTime\\":\\"$mio_agent_start\\"}"'
]

/** Linux reads /proc; macOS needs ps. With `reuseOnToolEvents`, a tool event (`mio_hook_tool_event`, set by
 *  `buildPosixClaudeDecisionModeLines`) takes the pane's last ps answer for the same PID and launch; every other
 *  event asks ps again, and each Claude process sends SessionStart first, so a reused PID never inherits an old
 *  answer. Needs `buildPosixHookMetadataCacheLines` first. */
export function buildHookProcessCapture(options: { reuseOnToolEvents?: boolean } = {}): string[] {
  const darwin = options.reuseOnToolEvents
    ? [
        '    mio_agent_cache= mio_agent_cached= mio_agent_header= mio_agent_key="$mio_agent_pid ${#MIO_AGENT_LAUNCH_TOKEN}:${MIO_AGENT_LAUNCH_TOKEN:-}"',
        // The pane's header cache file holds the record as its second line.
        '    if mio_hook_cache_file; then',
        '      mio_agent_cache=$mio_hook_cache_path',
        '      mio_hook_cache_read',
        '      mio_agent_header=$mio_hook_cache_line mio_agent_cached=$mio_hook_cache_agent',
        '    fi',
        `    case "\${mio_hook_tool_event:-}:$mio_agent_cached" in "1:$mio_agent_key {\\"pid\\":$mio_agent_pid,\\"platform\\":\\"darwin\\",\\"startTime\\":\\""?*'"}') mio_agent_process=\${mio_agent_cached#"$mio_agent_key "} ;; esac`,
        '    if [ -z "$mio_agent_process" ]; then',
        ...DARWIN_PS_CAPTURE.map((line) => `  ${line}`),
        // Only the hook's own caller (an unwrapped shell's PID is new on every run), only into a file the header
        // cache made, and never over another live agent sharing the pane, which would evict it on every switch.
        '      mio_agent_owner=${mio_agent_cached%% *}',
        '      case "$mio_agent_owner" in ""|*[!0-9]*|"$mio_agent_pid") ;; *) ! kill -0 "$mio_agent_owner" 2>/dev/null || mio_agent_cache= ;; esac',
        // A failed ps empties the record, so a later tool event can't reuse another process's answer.
        '      mio_agent_record=${mio_agent_process:+"$mio_agent_key $mio_agent_process"}',
        '      [ ! -f "$mio_agent_cache" ] || [ "$mio_agent_pid" != "${MIO_HOOK_AGENT_PID:-}" ] || [ "$mio_agent_cached" = "$mio_agent_record" ] || mio_hook_cache_write "$mio_agent_cache" "$mio_agent_header" "$mio_agent_record"',
        '    fi'
      ]
    : DARWIN_PS_CAPTURE
  return [
    'mio_agent_process= mio_agent_pid="${MIO_HOOK_AGENT_PID:-}"',
    // Field 2 after the command name is ppid; field 20 is the start time in clock ticks since boot.
    'mio_agent_stat_fields() { mio_agent_ppid=${2-}; mio_agent_start=${20-}; }',
    '[ -z "${MIO_PANE_KEY:-}" ] || case "$mio_agent_pid" in ""|*[!0-9]*) ;; *)',
    '  if [ -r "/proc/$mio_agent_pid/stat" ]; then',
    '    mio_agent_stat= mio_agent_line= mio_agent_boot= mio_agent_start= mio_agent_ppid= mio_agent_cmdline=',
    // Read to EOF: a command name may contain a newline, and the strip below takes the last ") ".
    '    while IFS= read -r mio_agent_line || [ -n "$mio_agent_line" ]; do mio_agent_stat="$mio_agent_stat$mio_agent_line "; mio_agent_line=; done 2>/dev/null < "/proc/$mio_agent_pid/stat"',
    '    mio_agent_stat_fields ${mio_agent_stat##*) }',
    // agy runs hooks via `sh -c`; a shell that forks for it leaves $PPID on that short-lived wrapper.
    '    case "${mio_agent_stat%%) *}" in *" (sh"|*" (dash"|*" (bash"|*" (zsh")',
    '      while IFS= read -r mio_agent_line || [ -n "$mio_agent_line" ]; do mio_agent_cmdline="$mio_agent_cmdline$mio_agent_line "; mio_agent_line=; done 2>/dev/null < "/proc/$mio_agent_pid/cmdline"',
    '      case "$mio_agent_cmdline" in *MIO_HOOK_AGENT_PID=*)',
    '        case "$mio_agent_ppid" in ""|0|1|*[!0-9]*) ;; *)',
    '          if [ -r "/proc/$mio_agent_ppid/stat" ]; then',
    '            mio_agent_pid=$mio_agent_ppid mio_agent_stat= mio_agent_line= mio_agent_start=',
    '            while IFS= read -r mio_agent_line || [ -n "$mio_agent_line" ]; do mio_agent_stat="$mio_agent_stat$mio_agent_line "; mio_agent_line=; done 2>/dev/null < "/proc/$mio_agent_pid/stat"',
    '            mio_agent_stat_fields ${mio_agent_stat##*) }',
    '          fi ;; esac ;; esac ;; esac',
    '    IFS= read -r mio_agent_boot 2>/dev/null < /proc/sys/kernel/random/boot_id',
    '    case "$mio_agent_start" in ""|*[!0-9]*) ;; *)',
    '      [ -z "$mio_agent_boot" ] || mio_agent_process="{\\"pid\\":$mio_agent_pid,\\"platform\\":\\"linux\\",\\"startTime\\":\\"$mio_agent_boot:$mio_agent_start\\"}" ;; esac',
    // Bash sets OSTYPE on macOS; other shells still ask uname.
    '  elif case "${OSTYPE-}" in darwin*) ;; *) [ "$(uname -s 2>/dev/null)" = Darwin ] ;; esac; then',
    ...darwin,
    '  fi ;;',
    'esac',
    ...buildHookTmuxPaneCapture()
  ]
}

/** A tmux pane's own server, socket and pane id: a hook from inside tmux names a conversation its
 *  server, not the Mio pane, keeps alive; also a lookup hint for the host's attachment check. */
export function buildHookTmuxPaneCapture(): string[] {
  return [
    'mio_tmux_pane=',
    'case "${TMUX_PANE:-}" in %[0-9]*) [ -z "${TMUX:-}" ] || mio_tmux_pane="$TMUX_PANE ${TMUX%,*,*}" ;; esac',
    '[ "$mio_tmux_pane" != "${MIO_INHERITED_TMUX:-}" ] || mio_tmux_pane='
  ]
}
