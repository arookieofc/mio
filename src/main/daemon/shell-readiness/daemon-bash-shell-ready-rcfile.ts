import { BASH_CWD_REPORT_BLOCK } from '../../pty/shell-startup/shell-cwd-report'
import { getPosixOmpShellWrapper } from '../../pty/shell-startup/omp-shell-wrapper'
import { MIO_CLI_POSIX_PATH_RESTORE } from '../../../shared/shell/launch/mio-cli-shell-path'
import { MANAGED_DATA_ACCOUNT_POSIX_RESTORE } from '../../../shared/shell/launch/agents/managed-data-account-shell'
import { getPosixCodexShellLaunchPreflight } from '../../../shared/shell/launch/agents/codex-shell-function'
import { getPosixClaudeShellFunction } from '../../../shared/shell/launch/agents/claude-shell-function'
import { BASH_PROMPT_COMMAND_COMPOSITION_BLOCK } from '../../pty/shell-startup/bash-prompt-command-composition'
import {
  BASH_OSC133_CAPTURE_USER_TRAP_BLOCK,
  BASH_OSC133_PRECMD_BLOCK,
  getBashOsc133PreexecGuardBlock
} from '../../pty/shell-startup/bash-osc133-lifecycle'
import {
  BASH_FEATURE_CHANNEL_BLOCK,
  SHELL_STARTUP_IDENTITY_MARKER_BLOCK
} from '../../pty/shell-startup/shell-templates'

export function getDaemonBashShellReadyRcfileContent(): string {
  return `# Mio daemon bash shell-ready wrapper
${BASH_FEATURE_CHANNEL_BLOCK}
${SHELL_STARTUP_IDENTITY_MARKER_BLOCK}
# Consume the feature channel before profiles so child processes cannot inherit the selection.
__mio_ready_marker=""
__mio_has_feature ready && __mio_ready_marker=1
unset _mio_shell_features
unset -f __mio_has_feature
# A system bashrc may already run ble.sh; it never exports this state, so exported copies are inherited.
for __mio_ble_var in _ble_attached _ble_decode_bind_state; do
  [[ -n "\${!__mio_ble_var+set}" ]] || continue
  case "$(declare -p "$__mio_ble_var" 2>/dev/null)" in "declare -x"*) unset "$__mio_ble_var" ;; esac
done
unset __mio_ble_var
[[ -f /etc/profile ]] && source /etc/profile
if [[ -f "$HOME/.bash_profile" ]]; then
  source "$HOME/.bash_profile"
elif [[ -f "$HOME/.bash_login" ]]; then
  source "$HOME/.bash_login"
elif [[ -f "$HOME/.profile" ]]; then
  source "$HOME/.profile"
fi
# Force bracketed paste on older readline so multiline startup prompts remain one literal paste.
[[ $- == *i* ]] && bind 'set enable-bracketed-paste on' 2>/dev/null
__mio_restore_agent_teams_path() {
  [[ -n "\${MIO_AGENT_TEAMS_SHIM_DIR:-}" ]] || return 0
  case "$PATH" in
    "\${MIO_AGENT_TEAMS_SHIM_DIR}"|"\${MIO_AGENT_TEAMS_SHIM_DIR}:"*) return 0 ;;
  esac
  export PATH="\${MIO_AGENT_TEAMS_SHIM_DIR}:$PATH"
}
__mio_restore_agent_teams_path
${MIO_CLI_POSIX_PATH_RESTORE}
# Restore the managed OpenCode config after user profiles may have replaced it.
[[ -n "\${MIO_OPENCODE_CONFIG_DIR:-}" ]] && export OPENCODE_CONFIG_DIR="\${MIO_OPENCODE_CONFIG_DIR}"
${MANAGED_DATA_ACCOUNT_POSIX_RESTORE}
[[ -n "\${MIO_MIMOCODE_CONFIG_DIR:-}" ]] && export MIMOCODE_CONFIG_DIR="\${MIO_MIMOCODE_CONFIG_DIR}"
${getPosixOmpShellWrapper()}
# Preserve the managed CODEX_HOME after user profiles.
[[ -n "\${MIO_CODEX_HOME:-}" ]] && export CODEX_HOME="\${MIO_CODEX_HOME}"
${getPosixCodexShellLaunchPreflight() + getPosixClaudeShellFunction()}
${BASH_CWD_REPORT_BLOCK}
# OSC 133 C/D clears stale agent status when a CLI exits without a stop hook.
__mio_initializing_wrapper=1
${BASH_OSC133_PRECMD_BLOCK}
__mio_osc133_preexec() {
${getBashOsc133PreexecGuardBlock('__mio_osc133_precmd|__mio_osc133_epilogue')}
  case "\${FUNCNAME[1]:-}" in
    __mio_osc133_*|__mio_restore_prompt_status|__bp_*) return 0 ;;
  esac
  case "$BASH_COMMAND" in
    __mio_osc133_precmd|__mio_osc133_epilogue) return 0 ;;
    # The prefix is only special while bash-preexec prompt hooks run.
    __bp_*) [[ -n "\${__mio_in_prompt_command:-}" ]] && return 0 ;;
  esac
  __mio_run_user_debug_trap
  # Chain the framework trap captured before each prompt's lifecycle re-arm.
  if [[ -n "\${__mio_chained_debug_trap:-}" ]]; then
    eval "$__mio_chained_debug_trap" || true
  fi
  [[ -z "\${__mio_in_prompt_command:-}" ]] || return 0
  # Emit C once per foreground command, excluding prompt hooks and repeated chained-trap calls.
  [[ -z "\${__mio_in_command:-}" ]] || return 0
  # functrace subshells (e.g. PS0 $(...)) inherit this trap but cannot set __mio_in_command here.
  (( BASH_SUBSHELL == 0 )) || return 0
  printf "\\033]133;C\\007"
  __mio_in_command=1
}
# Adopt the latest user trap before reclaiming lifecycle ownership.
__mio_osc133_epilogue() {
  # functrace runs DEBUG inside the adoption helpers; keep the prompt flag set so they cannot emit C.
  __mio_adopt_outer_debug_trap
  unset __mio_in_prompt_command
  trap '__mio_osc133_preexec' DEBUG
  # Readline renders PS1 after entering raw mode; prompt hooks still run in cooked mode.
  if [[ -n "$__mio_ready_marker" ]]; then
    # Attached ble.sh (0.3+) discards Bash's own prompt output and owns the TTY, so print directly.
    if [[ -n "\${_ble_attached-}" ]]; then
      # Its first render runs this before the key decoder attaches; wait for a later prompt.
      if [[ "\${_ble_decode_bind_state:-none}" != none ]]; then
        printf "\\033]777;mio-shell-ready\\007"
        __mio_ready_marker=""
      fi
    else
      PS1="\${PS1-}"'\\[\\e]777;mio-shell-ready\\a\\]'
      __mio_ready_marker=""
    fi
  fi
}
${BASH_PROMPT_COMMAND_COMPOSITION_BLOCK}
__mio_prepend_prompt_command "__mio_osc133_precmd"
__mio_append_prompt_command '__mio_in_debug_capture=1; __mio_prompt_had_functrace=""; if [[ -o functrace ]]; then __mio_prompt_had_functrace=1; set +T; fi; __mio_outer_debug_trap_spec="$(trap -p DEBUG)"; [[ -z "$__mio_prompt_had_functrace" ]] || set -T; unset __mio_prompt_had_functrace __mio_in_debug_capture'
__mio_append_prompt_command "__mio_osc133_epilogue"
${BASH_OSC133_CAPTURE_USER_TRAP_BLOCK}
# Arm DEBUG after setup so rcfile commands cannot emit a fake lifecycle before the first prompt.
__mio_initial_prompt=1
trap '__mio_osc133_preexec' DEBUG
unset __mio_initializing_wrapper
`
}
