# Automated App Launches

- Never activate apps or reveal windows on the user's desktop. `@headful` does not authorize
  foreground activation; run native-focus and visible-window tests on an isolated display or CI.
- Rebuild modified launch-policy code before launching; stale wrappers are unsafe.
