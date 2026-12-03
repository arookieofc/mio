import { basename, win32 as pathWin32 } from 'node:path'

export const POSIX_SHELL_STARTUP_COMMAND_ENV = 'MIO_POSIX_SHELL_STARTUP_COMMAND'

export function supportsPosixShellStartupCommand(shellPath: string): boolean {
  const shellName = pathWin32.basename(basename(shellPath)).toLowerCase()
  return shellName === 'bash' || shellName === 'zsh' || shellName === 'fish'
}

export function getBashStartupCommandPromptBlock(): string {
  return `if [[ \${${POSIX_SHELL_STARTUP_COMMAND_ENV}+present} == present ]]; then
  __mio_remove_startup_command_prompt_hook() {
    local __mio_item
    local -a __mio_remaining=()
    if (( BASH_VERSINFO[0] > 5 || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] >= 1) )); then
      for __mio_item in "\${PROMPT_COMMAND[@]+"\${PROMPT_COMMAND[@]}"}"; do
        [[ "$__mio_item" == "__mio_run_startup_command" ]] || __mio_remaining+=("$__mio_item")
      done
      PROMPT_COMMAND=("\${__mio_remaining[@]+"\${__mio_remaining[@]}"}")
    else
      for __mio_item in "\${__mio_prompt_command_suffix[@]+"\${__mio_prompt_command_suffix[@]}"}"; do
        [[ "$__mio_item" == "__mio_run_startup_command" ]] || __mio_remaining+=("$__mio_item")
      done
      __mio_prompt_command_suffix=("\${__mio_remaining[@]+"\${__mio_remaining[@]}"}")
    fi
  }
  __mio_run_startup_command() {
    local __mio_command="$${POSIX_SHELL_STARTUP_COMMAND_ENV}" __mio_status
    unset ${POSIX_SHELL_STARTUP_COMMAND_ENV}
    __mio_remove_startup_command_prompt_hook
    unset -f __mio_remove_startup_command_prompt_hook
    builtin history -s "$__mio_command" 2>/dev/null || true
    builtin printf '%s\n' "$__mio_command"
    eval "$__mio_command"
    __mio_status=$?
    unset -f __mio_run_startup_command
    return "$__mio_status"
  }
  __mio_append_prompt_command "__mio_run_startup_command"
fi`
}
