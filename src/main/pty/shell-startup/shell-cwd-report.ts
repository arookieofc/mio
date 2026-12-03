// Encode only on folder changes; re-send each prompt so a child shell's report cannot stick.
export const BASH_CWD_REPORT_BLOCK = `__mio_osc133_cwd_report() {
  if [[ -n "\${MSYSTEM:-}" && -z "\${WSL_DISTRO_NAME:-}" ]]; then
    # Virtual MSYS mounts need a native path probe; never publish them as Windows root folders.
    case "$PWD" in /[A-Za-z]|/[A-Za-z]/*|//*) ;; *) return 0 ;; esac
  fi
  if [[ "$PWD" != "\${__mio_cwd_reported-}" ]]; then
    __mio_cwd_reported=$PWD
    local LC_ALL=C __mio_e= __mio_c __mio_i
    for (( __mio_i = 0; __mio_i < \${#PWD}; __mio_i++ )); do
      __mio_c=\${PWD:__mio_i:1}
      case $__mio_c in
        [A-Za-z0-9/._~-]) __mio_e+=$__mio_c ;;
        *) builtin printf -v __mio_c '%d' "'$__mio_c"; builtin printf -v __mio_c '%%%02X' $(( __mio_c & 255 )); __mio_e+=$__mio_c ;;
      esac
    done
    if [[ -n "\${MSYSTEM:-}" && -z "\${WSL_DISTRO_NAME:-}" && "$__mio_e" != //* ]]; then
      __mio_e="/\${__mio_e:1:1}:/\${__mio_e:3}"
    fi
    __mio_cwd_encoded=$__mio_e
  fi
  builtin printf '\\033]7;file://localhost%s\\007' "\${__mio_cwd_encoded-}"
}`

export const ZSH_CWD_REPORT_BLOCK = `__mio_cwd_report() {
  builtin emulate -L zsh
  builtin setopt no_multibyte
  if [[ $PWD != \${__mio_cwd_reported-} ]]; then
    builtin typeset -g __mio_cwd_reported=$PWD
    local __mio_e= __mio_c __mio_i
    for (( __mio_i = 1; __mio_i <= $#PWD; __mio_i++ )); do
      __mio_c=$PWD[__mio_i]
      case $__mio_c in
        ([A-Za-z0-9/._~-]) __mio_e+=$__mio_c ;;
        (*) builtin printf -v __mio_c '%d' "'$__mio_c"; builtin printf -v __mio_c '%%%02X' $(( __mio_c & 255 )); __mio_e+=$__mio_c ;;
      esac
    done
    builtin typeset -g __mio_cwd_encoded=$__mio_e
  fi
  builtin printf '\\033]7;file://localhost%s\\007' "\${__mio_cwd_encoded-}"
}`
