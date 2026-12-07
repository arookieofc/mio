import { createHash } from 'node:crypto'
import { lstat } from 'node:fs/promises'
import { basename, relative, resolve } from 'node:path'
import { toLf } from '../../../shared/editor/saving/editor-end-of-line'
import {
  relativePathInsideRoot,
  normalizeRuntimePathForComparison
} from '../../../shared/file-access/cross-platform-path'
import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import {
  PROJECT_COVERAGE_PAGE_SIZE,
  PROJECT_COVERAGE_SOURCE_LIMIT,
  type ProjectCoverageFile,
  type ProjectCoverageLine,
  type ProjectCoverageSource,
  type ProjectCoverageSummary
} from '../../../shared/rpc-contract/editor/openidea-coverage'
import type { RunConfig } from './openidea-run-configs'
import { openIdeaErrorDetails, type startOpenIdeaServer } from './openidea-server'
import { coverageRevisionBlob, type CoverageRevision } from './openidea-coverage-revision'
import { canonicalProjectPath } from './openidea-project-path'

type Server = ReturnType<typeof startOpenIdeaServer>
type CoveragePlan =
  | { status: 'ready'; launch: RunConfig; report: { kind: string } }
  | { status: 'missingTool'; message: string }
  | { status: 'unsupported'; reason: string }
export type NativeCoverage = {
  runner: string
  hasBranches: boolean
  files: { path: string; lines: ProjectCoverageLine[] }[]
}
type CoverageBasis =
  | { kind: 'run'; startedAt: number }
  | { kind: 'import'; revision: CoverageRevision | null; omitted: boolean }

type StoredCoverageFile = { file: ProjectCoverageFile; lines: ProjectCoverageLine[] }

const MAX_FILES = 1000
const MAX_LINES = 160_000
const MAX_FILE_LINES = 12_000

export function canCollectProjectCoverage(config: RunConfig) {
  if (!config.isTest || typeof config.command !== 'string') {
    return false
  }
  const command = basename(config.command)
    .toLowerCase()
    .replace(/\.(?:exe|cmd|bat)$/u, '')
  if (command === 'go') {
    return (
      config.args[0] === 'test' && !config.args.some((arg) => /^--?coverprofile(?:=|$)/u.test(arg))
    )
  }
  return /^(?:pytest|python(?:3(?:\.\d+)?)?|npm|pnpm|yarn|bun|cargo)$/u.test(command)
}

async function prepareProjectCoverage(server: Server, config: RunConfig) {
  if (!canCollectProjectCoverage(config)) {
    throw new Error('Coverage is unavailable for this run configuration.')
  }
  const plan = await server.invoke<CoveragePlan>('coverage_prepare', { config })
  if (plan.status !== 'ready') {
    throw new Error(plan.status === 'unsupported' ? plan.reason : plan.message)
  }
  if (!['lcov', 'goProfile', 'exported'].includes(plan.report.kind)) {
    throw new Error('This coverage runner does not produce an isolated report.')
  }
  return plan
}

export class ProjectCoverage {
  readonly summary: ProjectCoverageSummary
  private readonly byPath: Map<string, StoredCoverageFile>
  private readonly hasBranches: boolean
  constructor(
    private readonly root: string,
    private readonly basis: CoverageBasis,
    report: NativeCoverage
  ) {
    this.byPath = new Map()
    this.hasBranches = report.hasBranches
    let covered = 0
    let executable = 0
    let omitted = basis.kind === 'import' && basis.omitted
    for (const entry of report.files) {
      const key = normalizeRuntimePathForComparison(entry.path)
      const path = relativePathInsideRoot(root, entry.path)
      if (
        !path ||
        path.split('/').some((part) => part.toLowerCase() === '.git') ||
        this.byPath.has(key)
      ) {
        omitted = true
        continue
      }
      if (!entry.lines.length) {
        continue
      }
      if (
        this.byPath.size === MAX_FILES ||
        executable + entry.lines.length > MAX_LINES ||
        entry.lines.length > MAX_FILE_LINES
      ) {
        omitted = true
        continue
      }
      const lines = entry.lines.map((line) => ({ ...line, line: line.line + 1 }))
      const file = {
        relativePath: path,
        covered: lines.filter((line) => line.hits > 0).length,
        executable: lines.length,
        firstLine: (lines.find((line) => !line.hits) ?? lines[0]).line
      }
      this.byPath.set(key, { file, lines })
      covered += file.covered
      executable += file.executable
    }
    this.summary = {
      runner: report.runner,
      files: this.byPath.size,
      covered,
      executable,
      omitted,
      ...(basis.kind === 'import' && { imported: { commit: basis.revision?.commit ?? null } })
    }
  }

  page(offset: number): ProjectCoverageFile[] {
    return [...this.byPath.values()]
      .slice(offset, offset + PROJECT_COVERAGE_PAGE_SIZE)
      .map((entry) => entry.file)
  }

  async source(relativePath: string): Promise<ProjectCoverageSource | null> {
    const entry = this.byPath.get(
      normalizeRuntimePathForComparison(resolve(this.root, relativePath))
    )
    if (!entry || (this.basis.kind === 'import' && !this.basis.revision)) {
      return null
    }
    const path = resolve(this.root, entry.file.relativePath)
    try {
      const real = await canonicalProjectPath(this.root, path)
      if (relative(path, real)) {
        return null
      }
      const before = await lstat(real)
      if (
        !before.isFile() ||
        (this.basis.kind === 'run' &&
          Math.max(before.mtimeMs, before.ctimeMs) > this.basis.startedAt)
      ) {
        return null
      }
      const { buffer, stats } = await readNodeFileWithinLimit(real, PROJECT_COVERAGE_SOURCE_LIMIT, {
        regularFileOnly: true
      })
      const after = await lstat(real)
      if (
        ![stats, after].every(
          (stat) =>
            stat.isFile() &&
            stat.ino === before.ino &&
            stat.dev === before.dev &&
            stat.mtimeMs === before.mtimeMs &&
            stat.ctimeMs === before.ctimeMs &&
            stat.size === before.size
        )
      ) {
        return null
      }
      const normalized = (bytes: Buffer) =>
        toLf(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
      const text = normalized(buffer)
      if (this.basis.kind === 'import' && this.basis.revision) {
        const reference = await coverageRevisionBlob(
          this.root,
          this.basis.revision,
          entry.file.relativePath
        )
        if (!reference || normalized(reference) !== text) {
          return null
        }
      }
      const digest = createHash('sha256').update(text).digest('hex')
      return { digest, lines: entry.lines, hasBranches: this.hasBranches }
    } catch {
      return null
    }
  }
}

async function collectProjectCoverage(
  server: Server,
  plan: Extract<CoveragePlan, { status: 'ready' }>,
  root: string,
  startedAt: number
) {
  const report = await server.invoke<NativeCoverage>('coverage_collect', { report: plan.report })
  const coverage = new ProjectCoverage(root, { kind: 'run', startedAt }, report)
  if (!coverage.summary.executable) {
    throw new Error('The run produced no coverage for files in this workspace.')
  }
  return coverage
}

export async function runProjectCoverage(
  server: Server,
  config: RunConfig,
  owner: { root: string; startedAt: number },
  execute: (launch: RunConfig) => Promise<{ id: number; code: number | null }>,
  beginCollection: () => boolean
) {
  const plan = await prepareProjectCoverage(server, config)
  const exit = await execute(plan.launch)
  if (exit.code === null || !beginCollection()) {
    return { exit }
  }
  try {
    return {
      exit,
      coverage: await collectProjectCoverage(server, plan, owner.root, owner.startedAt)
    }
  } catch (reason) {
    const error =
      openIdeaErrorDetails(reason)?.message ??
      (reason instanceof Error ? reason.message : String(reason))
    return { exit, error }
  }
}
