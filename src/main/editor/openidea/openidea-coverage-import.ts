import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import type {
  ProjectCoverageImport,
  ProjectCoverageLine
} from '../../../shared/rpc-contract/editor/openidea-coverage'
import { coverageArtifactPaths } from './openidea-coverage-import-paths'
import { resolveCoverageRevision } from './openidea-coverage-revision'
import { ProjectCoverage, type NativeCoverage } from './openidea-project-coverage'
import type { startOpenIdeaServer } from './openidea-server'

const MAX_REPORT_BYTES = 8 * 1024 * 1024
const MAX_REPORTED_PATHS = 2000
const MAX_GO_LINE_SPANS = 200_000
const MAX_COUNT = 0xffffffff

type SourceLookup = (path: string) => Promise<string | null>

async function readReport(root: string, relativePath: string, limit: number) {
  return (
    await readNodeFileWithinLimit(resolve(root, relativePath), limit, { regularFileOnly: true })
  ).buffer
}

async function goModule(root: string) {
  const path = await coverageArtifactPaths(root).existingFile('go.mod')
  if (!path) {
    return undefined
  }
  const bytes = await readReport(root, path, 64 * 1024).catch(() => undefined)
  return bytes?.toString('utf8').match(/^module[ \t]+["]?([^"\s]+)["]?[ \t]*$/mu)?.[1]
}

function mapSources(resolveFile: SourceLookup): SourceLookup {
  const files = new Map<string, Promise<string | null>>()
  return async (path) => {
    const known = files.get(path)
    if (known) {
      return known
    }
    if (files.size >= MAX_REPORTED_PATHS) {
      return null
    }
    const mapped = resolveFile(path)
    files.set(path, mapped)
    return mapped
  }
}

async function importLcov(
  server: ReturnType<typeof startOpenIdeaServer>,
  lines: string[],
  root: string,
  sourceFile: SourceLookup
) {
  const temp = await mkdtemp(join(tmpdir(), 'mio-coverage-import-'))
  try {
    const mapped = new Map<string, string>()
    const origins = new Map<string, string>()
    const sanitized: string[] = []
    let include = false
    let omitted = false
    for (const line of lines) {
      if (line.startsWith('SF:')) {
        const file = await sourceFile(line.slice(3))
        include = file !== null
        omitted ||= !include
        if (file) {
          let placeholder = mapped.get(file)
          if (!placeholder) {
            placeholder = join(temp, `source-${mapped.size}`)
            mapped.set(file, placeholder)
            origins.set(normalizeRuntimePathForComparison(placeholder), resolve(root, file))
          }
          sanitized.push(`SF:${placeholder}`)
        }
      } else if (include && line === 'end_of_record') {
        sanitized.push(line)
        include = false
      } else if (
        include &&
        /^(?:DA:\d+,\d+(?:,[A-Za-z0-9+/=]+)?|BRDA:\d+,\d+,\d+,(?:-|\d+))$/u.test(line)
      ) {
        sanitized.push(line)
      }
    }
    if (!mapped.size) {
      throw new Error('No coverage paths could be mapped to workspace files.')
    }
    // The native importer probes every source path. Give it only files in our private directory.
    const placeholders = [...mapped.values()]
    for (let offset = 0; offset < placeholders.length; offset += 32) {
      await Promise.all(
        placeholders
          .slice(offset, offset + 32)
          .map((path) => writeFile(path, '', { flag: 'wx', mode: 0o600 }))
      )
    }
    const path = join(temp, 'report.lcov')
    await writeFile(path, sanitized.join('\n'), { flag: 'wx', mode: 0o600 })
    const report = await server.invoke<NativeCoverage>('coverage_import', { path })
    return {
      omitted,
      report: {
        ...report,
        files: report.files.flatMap((file) => {
          const origin = origins.get(normalizeRuntimePathForComparison(file.path))
          return origin ? [{ ...file, path: origin }] : []
        })
      }
    }
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

type Block = { from: number; to: number; hits: number }

function goBlock(line: string) {
  const match = line.match(/^(.*):(\d+)\.(\d+),(\d+)\.(\d+)[ \t]+\d+[ \t]+(\d+)$/u)
  if (!match) {
    return null
  }
  const [, path, first, firstColumn, last, lastColumn, count] = match
  const from = Number(first) - 1
  const to = Number(last) - 1
  return from >= 0 && to >= from && to < 1_000_000
    ? {
        path,
        key: [first, firstColumn, last, lastColumn].join(':'),
        from,
        to,
        hits: Math.min(Number(count), MAX_COUNT)
      }
    : null
}

function goLineCoverage(blocks: Iterable<Block>): ProjectCoverageLine[] {
  const lines = new Map<number, ProjectCoverageLine>()
  for (const { from, to, hits } of blocks) {
    for (let n = from; n <= to; n++) {
      let line = lines.get(n)
      if (!line) {
        line = { line: n, hits: 0, branchesTotal: 0, branchesCovered: 0 }
        lines.set(n, line)
      }
      line.hits = Math.min(MAX_COUNT, line.hits + hits)
      line.branchesTotal++
      line.branchesCovered += Number(hits > 0)
    }
  }
  return [...lines.values()].sort((a, b) => a.line - b.line)
}

async function importGo(lines: string[], root: string, sourceFile: SourceLookup) {
  const files = new Map<string, Map<string, Block>>()
  let remaining = MAX_GO_LINE_SPANS
  let omitted = false
  for (const row of lines.slice(1)) {
    if (!row) {
      continue
    }
    const block = goBlock(row.trim())
    if (!block) {
      omitted = true
      continue
    }
    const file = await sourceFile(block.path)
    const cost = block.to - block.from + 1
    if (!file || cost > remaining) {
      omitted = true
      continue
    }
    remaining -= cost
    let blocks = files.get(file)
    if (!blocks) {
      blocks = new Map()
      files.set(file, blocks)
    }
    const prior = blocks.get(block.key)
    blocks.set(block.key, {
      from: block.from,
      to: block.to,
      hits: Math.min(MAX_COUNT, block.hits + (prior?.hits ?? 0))
    })
  }
  const report: NativeCoverage = {
    runner: 'Go cover profile',
    hasBranches: false,
    files: [...files].map(([path, blocks]) => ({
      path: resolve(root, path),
      lines: goLineCoverage(blocks.values())
    }))
  }
  return { report, omitted }
}

export async function importProjectCoverage(
  server: ReturnType<typeof startOpenIdeaServer>,
  root: string,
  input: ProjectCoverageImport
) {
  const file = await coverageArtifactPaths(root).existingFile(input.relativePath)
  if (!file) {
    throw new Error('Choose a regular coverage report inside this workspace.')
  }
  const reportBuffer = await readReport(root, file, MAX_REPORT_BYTES)
  if (reportBuffer.includes(0)) {
    throw new Error('Choose a text LCOV report or a Go cover profile.')
  }
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(reportBuffer).split(/\r?\n/u)
  const go = /^mode: (?:set|count|atomic)$/u.test(lines[0])
  if (!go && !lines.some((line) => line.startsWith('SF:'))) {
    throw new Error('Choose an LCOV report or a Go cover profile.')
  }
  const prefix = input.sourcePrefix ?? (go ? await goModule(root) : undefined)
  const find = mapSources(coverageArtifactPaths(root, prefix).sourceFile)
  const { report, omitted } = go
    ? await importGo(lines, root, find)
    : await importLcov(server, lines, root, find)
  const revision = input.commit ? await resolveCoverageRevision(root, input.commit) : null
  const result = new ProjectCoverage(root, { kind: 'import', revision, omitted }, report)
  if (!result.summary.executable) {
    throw new Error(
      'No coverage could be mapped to workspace files. Check the report’s source prefix.'
    )
  }
  return result
}
