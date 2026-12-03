# Low-level topology

```text
MIO terminal create --worktree active --title <task_name> --command "<agent_command>" --json
MIO terminal wait --terminal <handle> --for tui-idle --timeout-ms 60000 --json
MIO orchestration dispatch --task <task_id> --to <handle> --inject
```

To give a Task to a terminal or chat Mio did not start:

```text
MIO orchestration worker-start --task <task_id> --terminal <handle> --json
```
