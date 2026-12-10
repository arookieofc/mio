export type BugfixRiskFinding = {
  path: string
  reason: 'protected-path' | 'git-entry'
}

export type BugfixRisk =
  | { level: 'unclassified'; cause: 'policy' | 'diff' }
  | { level: 'L0' | 'L1'; fileCount: number }
  | { level: 'L2'; fileCount: number; reviewCount: number; findings: BugfixRiskFinding[] }
