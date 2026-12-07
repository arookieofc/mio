/** What an explicit terminal close removes. A pane close never stands in for its tab. */
export type TerminalSurfaceCloseTarget =
  | { kind: 'tab'; tabId: string }
  | { kind: 'pane'; tabId: string; leafId: string }

export type TerminalPaneCloseTarget = Extract<TerminalSurfaceCloseTarget, { kind: 'pane' }>
