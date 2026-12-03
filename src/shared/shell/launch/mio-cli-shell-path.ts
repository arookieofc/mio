// Login profiles can rebuild PATH; re-add Mio's CLI first and Mio's own agent copies last.
export const MIO_CLI_POSIX_PATH_RESTORE = `if [ -n "\${MIO_CLI_BIN_DIR:-}" ]; then
  case "\${PATH:-}" in
    "$MIO_CLI_BIN_DIR"|"$MIO_CLI_BIN_DIR":*) ;;
    *) export PATH="$MIO_CLI_BIN_DIR\${PATH:+:$PATH}" ;;
  esac
fi
if [ -n "\${MIO_MANAGED_AGENT_PATH:-}" ]; then
  case ":\${PATH:-}:" in
    *":$MIO_MANAGED_AGENT_PATH:"*) ;;
    *) export PATH="\${PATH:+$PATH:}$MIO_MANAGED_AGENT_PATH" ;;
  esac
fi`
