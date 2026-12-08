export const BASH_OSC133_PRECMD_BLOCK = `__mio_osc133_precmd() {
  local exit_code=$?
  __mio_in_prompt_command=1
  __mio_osc133_cwd_report
  if [[ -n "\${__mio_in_command:-}" ]]; then
    printf "\\033]133;D;%s\\007" "$exit_code"
    unset __mio_in_command
  fi
  printf "\\033]133;A\\007"
  return "$exit_code"
}`

export function getBashOsc133PreexecGuardBlock(promptCommands: string): string {
  return `  if [[ -n "\${__mio_prompt_status_capture_command:-}" && "$BASH_COMMAND" == "$__mio_prompt_status_capture_command" ]]; then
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
          '(( __mio_exit_code == 0 ))'|'__mio_restore_prompt_status "$__mio_exit_code"'|'eval "$__mio_prompt_part"'|'eval "$__mio_final_prompt_command"'|__mio_dispatching_user_prompt_command=*|${promptCommands}) return 0 ;;
        esac
      fi
    elif [[ "\${FUNCNAME[1]:-}" == "__mio_run_prompt_command_array" || "$BASH_COMMAND" == "__mio_run_prompt_command_array" ]]; then
      return 0
    fi
    [[ -z "\${__mio_in_legacy_prompt_wrapper:-}" || -n "\${__mio_dispatching_user_prompt_command:-}" ]] || return 0
    if [[ -n "\${__mio_in_prompt_command:-}" && "$BASH_COMMAND" == "__mio_in_debug_capture=1" ]]; then
      return 0
    fi
  fi`
}

export const BASH_OSC133_CAPTURE_USER_TRAP_BLOCK = `__mio_had_functrace=""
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
unset __mio_prompt_command_normalized`
