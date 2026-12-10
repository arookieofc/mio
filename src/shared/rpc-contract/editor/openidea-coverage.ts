export const PROJECT_COVERAGE_PAGE_SIZE = 30
export const PROJECT_COVERAGE_SOURCE_LIMIT = 1024 * 1024

export type ProjectCoverageImport = {
  relativePath: string
  sourcePrefix?: string
  commit?: string
}

export type ProjectCoverageLine = {
  line: number
  hits: number
  branchesTotal: number
  branchesCovered: number
}

export type ProjectCoverageFile = {
  relativePath: string
  covered: number
  executable: number
  firstLine: number
}

export type ProjectCoverageSummary = {
  runner: string
  files: number
  covered: number
  executable: number
  omitted: boolean
  imported?: { commit: string | null }
}

export type ProjectCoverageSource = {
  digest: string
  hasBranches: boolean
  lines: ProjectCoverageLine[]
}
