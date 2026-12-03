export const BASH_PROMPT_COMMAND_COMPOSITION_BLOCK = `# Finish bash-preexec's deferred install now; composing PROMPT_COMMAND would strand its install string.
# Not under function tracing: there Mio's chained DEBUG trap fires preexec during prompt hooks, pairing the wrong command.
# Not for a multi-element PROMPT_COMMAND before bash 5.1: the install rewrites only element 0, so preexec reports the later elements.
if [[ -n "\${__bp_install_string:-}" && -z "\${__bp_enable_subshells:-}" && ! -o functrace && "\${PROMPT_COMMAND[*]:-}" == *"$__bp_install_string"* ]] &&
  ! shopt -q extdebug &&
  { [[ "\${!PROMPT_COMMAND[*]}" == 0 ]] || (( BASH_VERSINFO[0] > 5 || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] >= 1) )); }; then
  # Its recursion guards skip the install's precmd run (the first prompt runs it) and keep this rcfile out of preexec.
  __bp_inside_precmd=1 __bp_inside_preexec=1
  eval "$__bp_install_string"
  __bp_preexec_interactive_mode=""
  __bp_inside_precmd=0 __bp_inside_preexec=0
fi
__mio_normalize_prompt_command_part() {
  local __mio_value="$1" __mio_output_name="$2" __mio_character __mio_chunk
  local __mio_value_length=\${#1} __mio_suffix_length=0 __mio_backslash_length=0
  local __mio_output_length __mio_scan_start
  while (( __mio_value_length - __mio_suffix_length >= 1024 )); do
    __mio_scan_start=$(( __mio_value_length - __mio_suffix_length - 1024 ))
    __mio_chunk="\${__mio_value:__mio_scan_start:1024}"
    case "$__mio_chunk" in
      *[!$' \\t\\n;']*) break ;;
      *) __mio_suffix_length=$(( __mio_suffix_length + 1024 )) ;;
    esac
  done
  while (( __mio_suffix_length < __mio_value_length )); do
    __mio_character="\${__mio_value: -__mio_suffix_length - 1:1}"
    case "$__mio_character" in
      ' '|$'\\t'|$'\\n'|';') __mio_suffix_length=$(( __mio_suffix_length + 1 )) ;;
      *) break ;;
    esac
  done
  __mio_output_length=$(( \${#__mio_value} - __mio_suffix_length ))
  while (( __mio_output_length - __mio_backslash_length >= 1024 )); do
    __mio_scan_start=$(( __mio_output_length - __mio_backslash_length - 1024 ))
    __mio_chunk="\${__mio_value:__mio_scan_start:1024}"
    case "$__mio_chunk" in
      *[!\\\\]*) break ;;
      *) __mio_backslash_length=$(( __mio_backslash_length + 1024 )) ;;
    esac
  done
  while (( __mio_backslash_length < __mio_output_length )); do
    __mio_character="\${__mio_value:__mio_output_length - __mio_backslash_length - 1:1}"
    [[ "$__mio_character" == '\\' ]] || break
    __mio_backslash_length=$(( __mio_backslash_length + 1 ))
  done
  # Preserve the first separator when an odd backslash run escapes it.
  if (( __mio_suffix_length > 0 && __mio_backslash_length % 2 == 1 )); then
    __mio_suffix_length=$(( __mio_suffix_length - 1 ))
    __mio_backslash_length=0
  fi
  __mio_output_length=$(( \${#__mio_value} - __mio_suffix_length ))
  __mio_value="\${__mio_value:0:__mio_output_length}"
  # Bash 4.4-5.0 scalar prompt evaluation preserves an odd terminal backslash.
  if (( __mio_suffix_length == 0 && ((BASH_VERSINFO[0] == 4 && BASH_VERSINFO[1] >= 4) || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] == 0)) && __mio_backslash_length % 2 == 1 )); then
    __mio_value="$__mio_value\\\\"
  fi
  printf -v "$__mio_output_name" '%s' "$__mio_value"
}
__mio_restore_prompt_status() {
  return "$1"
}
__mio_update_user_debug_trap() {
  local __mio_debug_trap_spec="$1" __mio_unchanged_debug_trap_spec="$2"
  local __mio_debug_trap_command
  [[ "$__mio_debug_trap_spec" != "$__mio_unchanged_debug_trap_spec" ]] || return 0
  [[ "$__mio_debug_trap_spec" != "trap -- '__mio_osc133_preexec' DEBUG" ]] || return 0
  if [[ -z "$__mio_debug_trap_spec" ]]; then
    __mio_user_debug_trap=""
    unset __mio_chained_debug_trap
    return 0
  fi
  __mio_debug_trap_command="\${__mio_debug_trap_spec#trap -- }"
  __mio_debug_trap_command="\${__mio_debug_trap_command% DEBUG}"
  eval "__mio_user_debug_trap=$__mio_debug_trap_command"
  unset __mio_chained_debug_trap
}
__mio_run_user_debug_trap() {
  if [[ -n "\${__mio_user_debug_trap:-}" ]]; then
    eval "$__mio_user_debug_trap" || true
  fi
}
__mio_adopt_outer_debug_trap() {
  local __mio_debug_trap_spec="\${__mio_outer_debug_trap_spec:-}"
  unset __mio_outer_debug_trap_spec
  __mio_update_user_debug_trap "$__mio_debug_trap_spec" "trap -- '__mio_osc133_preexec' DEBUG"
}
__mio_run_prompt_command_array() {
  local __mio_exit_code="\${__mio_prompt_status:-$?}" __mio_prompt_part __mio_prompt_index __mio_user_count
  local __mio_suffix_part
  local __mio_final_prompt_command
  local __mio_in_prompt_dispatch=1 __mio_dispatching_user_prompt_command=""
  unset __mio_prompt_status
  __mio_adopt_outer_debug_trap
  trap '__mio_osc133_preexec' DEBUG
  for __mio_prompt_part in "\${__mio_prompt_command_prefix[@]+"\${__mio_prompt_command_prefix[@]}"}"; do
    if (( __mio_exit_code == 0 )); then
      eval "$__mio_prompt_part"
    else
      __mio_restore_prompt_status "$__mio_exit_code" || eval "$__mio_prompt_part"
    fi
  done
  __mio_user_count=0
  for __mio_prompt_part in "\${__mio_prompt_command_array[@]+"\${__mio_prompt_command_array[@]}"}"; do
    __mio_user_count=$(( __mio_user_count + 1 ))
  done
  for (( __mio_prompt_index = 0; __mio_prompt_index + 1 < __mio_user_count; __mio_prompt_index++ )); do
    __mio_prompt_part="\${__mio_prompt_command_array[__mio_prompt_index]}"
    __mio_dispatching_user_prompt_command=1
    if (( __mio_exit_code == 0 )); then
      eval "$__mio_prompt_part"
    else
      __mio_restore_prompt_status "$__mio_exit_code" || eval "$__mio_prompt_part"
    fi
    __mio_dispatching_user_prompt_command=""
  done
  if (( __mio_user_count > 0 )); then
    __mio_prompt_part="\${__mio_prompt_command_array[__mio_user_count - 1]}"
    # Why: keep the final user hook and Mio suffixes in one status-preserving eval.
    __mio_final_prompt_command='eval "$__mio_prompt_part"'
    for __mio_suffix_part in "\${__mio_prompt_command_suffix[@]+"\${__mio_prompt_command_suffix[@]}"}"; do
      __mio_final_prompt_command+=$'\\n'"$__mio_suffix_part"
    done
    __mio_dispatching_user_prompt_command=1
    if (( __mio_exit_code == 0 )); then
      eval "$__mio_final_prompt_command"
    else
      __mio_restore_prompt_status "$__mio_exit_code" || eval "$__mio_final_prompt_command"
    fi
    __mio_dispatching_user_prompt_command=""
  else
    for __mio_prompt_part in "\${__mio_prompt_command_suffix[@]+"\${__mio_prompt_command_suffix[@]}"}"; do
      if (( __mio_exit_code == 0 )); then
        eval "$__mio_prompt_part"
      else
        __mio_restore_prompt_status "$__mio_exit_code" || eval "$__mio_prompt_part"
      fi
    done
  fi
  return "$__mio_exit_code"
}
__mio_finish_legacy_prompt_dispatch() {
  local __mio_suffix_part
  if [[ -n "\${__mio_in_prompt_command:-}" ]]; then
    for __mio_suffix_part in "\${__mio_prompt_command_suffix[@]+"\${__mio_prompt_command_suffix[@]}"}"; do
      eval "$__mio_suffix_part"
    done
  fi
}
__mio_normalize_prompt_command() {
  [[ -z "\${__mio_prompt_command_normalized:-}" ]] || return 0
  local __mio_prompt_part
  local -a __mio_normalized=()
  for __mio_prompt_part in "\${PROMPT_COMMAND[@]+"\${PROMPT_COMMAND[@]}"}"; do
    __mio_normalize_prompt_command_part "$__mio_prompt_part" __mio_prompt_part
    [[ -n "$__mio_prompt_part" ]] && __mio_normalized+=("$__mio_prompt_part")
  done
  __mio_prompt_command_normalized=1
  if (( BASH_VERSINFO[0] > 5 || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] >= 1) )); then
    PROMPT_COMMAND=("\${__mio_normalized[@]+"\${__mio_normalized[@]}"}")
  else
    __mio_prompt_command_array=("\${__mio_normalized[@]+"\${__mio_normalized[@]}"}")
    __mio_prompt_command_prefix=()
    __mio_prompt_command_suffix=()
    unset PROMPT_COMMAND
    # Why: PID scope distinguishes legacy prompt dispatch from ordinary user command text.
    __mio_prompt_status_variable="__mio_prompt_status_$$"
    __mio_prompt_status_capture_command="$__mio_prompt_status_variable=\\$?"
    __mio_prompt_status_value="\\\${$__mio_prompt_status_variable}"
    # Why: a changed DEBUG trap misses the capture command, and bash <= 4.3 reverts traps set in functions.
    PROMPT_COMMAND="$__mio_prompt_status_capture_command; __mio_in_legacy_prompt_wrapper=1; __mio_prompt_status=$__mio_prompt_status_value"'; __mio_prompt_had_functrace=""; if [[ -o functrace ]]; then __mio_prompt_had_functrace=1; set +T; fi; __mio_outer_debug_trap_spec="$(trap -p DEBUG)"; [[ -z "$__mio_prompt_had_functrace" ]] || set -T; unset __mio_prompt_had_functrace; __mio_run_prompt_command_array; __mio_finish_legacy_prompt_dispatch; trap __mio_osc133_preexec DEBUG; unset __mio_in_legacy_prompt_wrapper'
  fi
}
__mio_prepend_prompt_command() {
  local command="$1"
  __mio_normalize_prompt_command
  if (( BASH_VERSINFO[0] > 5 || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] >= 1) )); then
    PROMPT_COMMAND=("$command" "\${PROMPT_COMMAND[@]+"\${PROMPT_COMMAND[@]}"}")
  else
    __mio_prompt_command_prefix=("$command" "\${__mio_prompt_command_prefix[@]+"\${__mio_prompt_command_prefix[@]}"}")
  fi
}
__mio_append_prompt_command() {
  local command="$1"
  __mio_normalize_prompt_command
  if (( BASH_VERSINFO[0] > 5 || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] >= 1) )); then
    PROMPT_COMMAND+=("$command")
  else
    __mio_prompt_command_suffix+=("$command")
  fi
}`
