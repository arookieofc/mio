// Keep start-failed/process-exited outcomes in memory beside start tokens; relaunch makes unbound panes restorable again.

export type PaneOutcome = 'failed' | 'exited'

/** What one apply changed; null clears the leaf's outcome. */
export type PaneOutcomeChanges = Readonly<Record<string, PaneOutcome | null>>
