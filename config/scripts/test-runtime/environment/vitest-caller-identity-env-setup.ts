// Clear the launching terminal’s inherited Mio identity so test branches depend on fixture env, not which agent launched runner.
// Clear the launching terminal's identity too: macOS /etc/zshrc and /etc/bashrc source /etc/{zsh,bash}rc_$TERM_PROGRAM.
for (const name of [
  'MIO_AGENT_SESSION_ID',
  'MIO_STRUCTURED_SESSION',
  'MIO_WORKTREE_ID',
  'MIO_WORKSPACE_ID',
  'MIO_RUNTIME_SOURCE_ID',
  'MIO_RUNTIME_SOURCE_INCARNATION',
  'MIO_RUNTIME_SOURCE_PROFILE_PATH',
  'TERM_PROGRAM',
  'TERM_PROGRAM_VERSION',
  'TERM_SESSION_ID'
]) {
  delete process.env[name]
}
