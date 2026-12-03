import { BASH_CWD_REPORT_BLOCK } from '../../pty/shell-startup/shell-cwd-report'
/** Bash has one --rcfile wrapper, so login startup, OSC hooks and readiness share this file. */
import { BASH_PROMPT_COMMAND_COMPOSITION_BLOCK } from '../../pty/shell-startup/bash-prompt-command-composition'
import { MIO_CLI_POSIX_PATH_RESTORE } from '../../../shared/shell/launch/mio-cli-shell-path'
import { MANAGED_DATA_ACCOUNT_POSIX_RESTORE } from '../../../shared/shell/launch/agents/managed-data-account-shell'
import { WSL_MANAGED_CLI_PATH_RESTORE } from '../../wsl/execution/wsl-managed-cli-path-restore'
import { getPosixOmpShellWrapper } from '../../pty/shell-startup/omp-shell-wrapper'
import { getPosixCodexShellLaunchPreflight } from '../../../shared/shell/launch/agents/codex-shell-function'
import { getPosixClaudeShellFunction } from '../../../shared/shell/launch/agents/claude-shell-function'
import { getBashStartupCommandPromptBlock } from '../../pty/shell-startup/posix-shell-startup-command'
import {
  BASH_FEATURE_CHANNEL_BLOCK,
  SHELL_STARTUP_IDENTITY_MARKER_BLOCK
} from '../../pty/shell-startup/shell-templates'
import { SHELL_READY_MARKER_ESCAPED } from './local-pty-shell-ready-marker'

export function getBashShellReadyRcfileContent(): string {
  return `# Mio bash shell-ready wrapper
${BASH_FEATURE_CHANNEL_BLOCK}
${SHELL_STARTUP_IDENTITY_MARKER_BLOCK}
# Consume feature selection before startup files can inherit it into children.
__mio_ready_marker=""
__mio_has_feature ready && __mio_ready_marker=1
unset _mio_shell_features
unset -f __mio_has_feature
[[ -f /etc/profile ]] && source /etc/profile
if [[ -f "$HOME/.bash_profile" ]]; then
  source "$HOME/.bash_profile"
elif [[ -f "$HOME/.bash_login" ]]; then
  source "$HOME/.bash_login"
elif [[ -f "$HOME/.profile" ]]; then
  source "$HOME/.profile"
fi
# Older readline needs explicit bracketed paste so multiline prompts do not submit each newline.
[[ $- == *i* ]] && bind 'set enable-bracketed-paste on' 2>/dev/null
# Login profiles may already source .bashrc; sourcing it again would duplicate PATH, hooks and prompt setup.
__mio_restore_agent_teams_path() {
  [[ -n "\${MIO_AGENT_TEAMS_SHIM_DIR:-}" ]] || return 0
  case "$PATH" in
    "\${MIO_AGENT_TEAMS_SHIM_DIR}"|"\${MIO_AGENT_TEAMS_SHIM_DIR}:"*) return 0 ;;
  esac
  export PATH="\${MIO_AGENT_TEAMS_SHIM_DIR}:$PATH"
}
__mio_restore_agent_teams_path
${MIO_CLI_POSIX_PATH_RESTORE}
${WSL_MANAGED_CLI_PATH_RESTORE}
# Restore Mio-managed config after user startup files may override it.
[[ -n "\${MIO_OPENCODE_CONFIG_DIR:-}" ]] && export OPENCODE_CONFIG_DIR="\${MIO_OPENCODE_CONFIG_DIR}"
${MANAGED_DATA_ACCOUNT_POSIX_RESTORE}
[[ -n "\${MIO_MIMOCODE_CONFIG_DIR:-}" ]] && export MIMOCODE_CONFIG_DIR="\${MIO_MIMOCODE_CONFIG_DIR}"
${getPosixOmpShellWrapper()}
# Profile scripts must not replace Mio's runtime CODEX_HOME.
[[ -n "\${MIO_CODEX_HOME:-}" ]] && export CODEX_HOME="\${MIO_CODEX_HOME}"
${getPosixCodexShellLaunchPreflight() + getPosixClaudeShellFunction()}
${BASH_CWD_REPORT_BLOCK}
# OSC 133 C/D clears agent status after interrupted CLIs exit without sending Stop/SessionEnd hooks.
__mio_initializing_wrapper=1
__mio_osc133_precmd() {
  local exit_code=$?
  __mio_in_prompt_command=1
  __mio_osc133_cwd_report
  if [[ -n "\${__mio_in_command:-}" ]]; then
    printf "\\033]133;D;%s\\007" "$exit_code"
    unset __mio_in_command
  fi
  printf "\\033]133;A\\007"
  return "$exit_code"
}
__mio_osc133_prompt_done() {
  # functrace runs DEBUG inside the adoption helpers; keep the prompt flag set so they cannot emit C.
  __mio_adopt_outer_debug_trap
  unset __mio_in_prompt_command
  trap '__mio_osc133_preexec' DEBUG
}
__mio_osc133_preexec() {
  if [[ -n "\${__mio_prompt_status_capture_command:-}" && "$BASH_COMMAND" == "$__mio_prompt_status_capture_command" ]]; then
    unset __mio_initial_prompt
    __mio_in_legacy_prompt_wrapper=1
    return 0
  fi
  if [[ -n "\${__mio_initializing_wrapper:-}\${__mio_in_debug_capture:-}\${__mio_initial_prompt:-}\${__mio_in_prompt_dispatch:-}\${__mio_in_legacy_prompt_wrapper:-}\${__mio_in_prompt_command:-}" ]]; then
    [[ -z "\${__mio_initializing_wrapper:-}\${__mio_in_debug_capture:-}" ]] || return 0
    if [[ -n "\${__mio_initial_prompt:-}" && "$BASH_COMMAND" == "__mio_osc133_precmd" ]]; then
      unset __mio_initial_prompt; return 0
    fi
    if [[ -n "\${__mio_in_prompt_dispatch:-}" ]]; then
      [[ -n "\${__mio_dispatching_user_prompt_command:-}" ]] || return 0
      if [[ "\${FUNCNAME[1]:-}" == "__mio_run_prompt_command_array" ]]; then
        case "$BASH_COMMAND" in
          '(( __mio_exit_code == 0 ))'|'__mio_restore_prompt_status "$__mio_exit_code"'|'eval "$__mio_prompt_part"'|'eval "$__mio_final_prompt_command"'|__mio_dispatching_user_prompt_command=*|__mio_osc133_precmd|__mio_osc133_prompt_done|__mio_prompt_mark) return 0 ;;
        esac
      fi
    elif [[ "\${FUNCNAME[1]:-}" == "__mio_run_prompt_command_array" || "$BASH_COMMAND" == "__mio_run_prompt_command_array" ]]; then
      return 0
    fi
    [[ -z "\${__mio_in_legacy_prompt_wrapper:-}" || -n "\${__mio_dispatching_user_prompt_command:-}" ]] || return 0
    if [[ -n "\${__mio_in_prompt_command:-}" && "$BASH_COMMAND" == "__mio_in_debug_capture=1" ]]; then
      return 0
    fi
  fi
  case "\${FUNCNAME[1]:-}" in __mio_osc133_*|__mio_prompt_mark|__mio_restore_prompt_status) return 0 ;; esac
  case "$BASH_COMMAND" in __mio_osc133_precmd|__mio_osc133_prompt_done|__mio_prompt_mark) return 0 ;; esac
  __mio_run_user_debug_trap
  [[ -z "\${__mio_in_prompt_command:-}" ]] || return 0
  [[ -z "\${__mio_in_command:-}" ]] || return 0
  # functrace subshells (e.g. PS0 $(...)) inherit this trap but cannot set __mio_in_command here.
  (( BASH_SUBSHELL == 0 )) || return 0
  # DEBUG runs per simple command; chained traps may reenter for the same foreground command.
  printf "\\033]133;C\\007"
  __mio_in_command=1
}
${BASH_PROMPT_COMMAND_COMPOSITION_BLOCK}
# Capture $? before the user's PROMPT_COMMAND chain mutates it.
__mio_prepend_prompt_command "__mio_osc133_precmd"
# Mark readiness after user prompt setup without rerunning startup files.
if [[ -n "$__mio_ready_marker" ]]; then
  __mio_prompt_mark() {
    printf "${SHELL_READY_MARKER_ESCAPED}"
  }
  __mio_append_prompt_command "__mio_prompt_mark"
fi
__mio_append_prompt_command '__mio_in_debug_capture=1; __mio_prompt_had_functrace=""; if [[ -o functrace ]]; then __mio_prompt_had_functrace=1; set +T; fi; __mio_outer_debug_trap_spec="$(trap -p DEBUG)"; [[ -z "$__mio_prompt_had_functrace" ]] || set -T; unset __mio_prompt_had_functrace __mio_in_debug_capture'
__mio_append_prompt_command "__mio_osc133_prompt_done"
${getBashStartupCommandPromptBlock()}
__mio_had_functrace=""
[[ -o functrace ]] && __mio_had_functrace=1
set +T
__mio_debug_trap_spec="$(trap -p DEBUG)"
[[ -z "$__mio_had_functrace" ]] || set -T
if [[ -n "$__mio_debug_trap_spec" && "$__mio_debug_trap_spec" != "trap -- '__mio_osc133_preexec' DEBUG" ]]; then
  __mio_debug_trap_command="\${__mio_debug_trap_spec#trap -- }"
  __mio_debug_trap_command="\${__mio_debug_trap_command% DEBUG}"
  eval "__mio_user_debug_trap=$__mio_debug_trap_command"
fi
unset __mio_debug_trap_spec __mio_debug_trap_command __mio_had_functrace
unset -f __mio_normalize_prompt_command_part __mio_normalize_prompt_command __mio_prepend_prompt_command __mio_append_prompt_command
unset __mio_prompt_command_normalized
# Arm DEBUG after wrapper setup to avoid fake foreground C/D events before the first prompt.
__mio_initial_prompt=1
trap '__mio_osc133_preexec' DEBUG
unset __mio_initializing_wrapper
`
}
