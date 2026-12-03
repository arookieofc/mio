// A slot's PID marker can be empty or garbled after a crash; these shell pieces write it safely and judge it fail-closed (#51014).

/** Shell that records `value` at `path` via temp file and rename, so an interrupted write leaves no empty marker. */
export function writeMiodPidAtomicallyCommand(value: string, path: string): string {
  return `echo ${value} > "${path}.tmp" && mv -f "${path}.tmp" "${path}"`
}

/** Defines `miod_slot_busy L S` (0 another process's argv names an entry, 1 none, 2 unprovable) and `miod_unnamed`. */
export function posixSlotProcessScanShellFunction(): string {
  // The glob expands before this shell forks a reader, so only $$ and $PPID can be the probe.
  // A listed process whose argv cannot be read may run the slot, so it is unprovable, not absent.
  const viaProc =
    'for miod_sp in /proc/[0-9]*; do miod_sp=${miod_sp#/proc/}; ' +
    '{ [ "$miod_sp" = "$$" ] || [ "$miod_sp" = "$PPID" ]; } && continue; ' +
    'miod_sa=$(tr "\\000" " " 2>/dev/null < "/proc/$miod_sp/cmdline") || ' +
    '{ [ -e "/proc/$miod_sp" ] && return 2; continue; }; ' +
    'case "$miod_sa" in *"$1"* | *"$2"*) return 0;; esac; done; return 1;'
  // A subshell that has not exec'd ps yet carries this shell's argv, so skip this shell's children.
  // The match is printed, not exited on, so no shell's last-pipeline-stage semantics matter.
  const viaPs =
    'miod_sl=$(ps -A -ww -o pid= -o ppid= -o args= 2>/dev/null) && [ -n "$miod_sl" ] || return 2; ' +
    'miod_sm=$(printf "%s\\n" "$miod_sl" | while read -r miod_sp miod_spp miod_sa; do ' +
    '{ [ "$miod_sp" = "$$" ] || [ "$miod_sp" = "$PPID" ] || [ "$miod_spp" = "$$" ]; } && continue; ' +
    // The leading "(" keeps older bash parsers from closing $( at the pattern's ")".
    'case "$miod_sa" in (*"$1"* | *"$2"*) echo busy; break;; esac; done); ' +
    '[ -n "$miod_sm" ] && return 0; return 1;'
  return (
    `miod_slot_busy() { if [ -r /proc/self/cmdline ]; then ${viaProc} fi; ${viaPs} }; ` +
    // A marker naming no PID is stale only when no process runs this slot.
    'miod_unnamed() { miod_slot_busy "$miod_launcher" "$miod_server"; ' +
    'case $? in 1) echo DEAD;; *) echo UNKNOWN;; esac; };'
  )
}
