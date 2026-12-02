import { isAbsolute, relative, sep } from 'node:path'
import {
  extractTerminalFileLinkReadings,
  resolveTerminalFileLink
} from '../../../shared/terminal/links/terminal-links'
import type { ProjectTestCase } from '../../../shared/rpc-contract/editor/openidea-run'
import { canonicalProjectPath } from './openidea-project-path'
import type { startOpenIdeaServer } from './openidea-server'

type Report = Omit<ProjectTestCase, 'detail' | 'index'> & {
  message: string | null
  output: string | null
  stdout: string | null
}
const MAX_DETAIL = 8192
const MAX_REPORT_DETAILS = 2 * 1024 * 1024

export async function readRunReports(
  server: ReturnType<typeof startOpenIdeaServer>,
  run: number,
  sinceMs: number
) {
  const reports = await server.invoke<Report[]>('run_test_reports', { run, sinceMs })
  const tests = reports.map(({ name, className, status, durationMs }, index) => ({
    index,
    name: name.slice(0, 512),
    className: className.slice(0, 512),
    status,
    durationMs,
    detail: ''
  }))
  let remaining = MAX_REPORT_DETAILS
  // Preserve failed-test stacks first when a suite emits large logs.
  for (const failed of [true, false]) {
    for (const test of tests) {
      if ((test.status === 'failed') !== failed) {
        continue
      }
      const { message, output, stdout } = reports[test.index]
      const parts = [message, output, stdout].filter((s): s is string => Boolean(s))
      const limit = Math.min(remaining, MAX_DETAIL)
      const detail = parts
        .map((s) => s.slice(0, limit))
        .join('\n')
        .slice(0, limit)
      const length = parts.reduce((n, s) => n + s.length, Math.max(0, parts.length - 1))
      test.detail = length > detail.length ? `${detail}…` : detail
      remaining -= detail.length
    }
  }
  return tests
}

export async function runTestSource(
  server: ReturnType<typeof startOpenIdeaServer>,
  root: string,
  cwd: string,
  report: ProjectTestCase
) {
  for (const line of report.detail.split(/\r?\n/u)) {
    const { links, guesses } = extractTerminalFileLinkReadings(line)
    for (const link of [...guesses.toReversed(), ...links]) {
      if (!link.line) {
        continue
      }
      const target = resolveTerminalFileLink(link, cwd)
      if (!target || !isAbsolute(target.absolutePath)) {
        continue
      }
      let file = await canonicalProjectPath(root, target.absolutePath).catch(() => null)
      if (!file && !/[\\/]/u.test(link.pathText)) {
        const matches = await server.invoke<string[]>('find_files_named', { name: link.pathText })
        if (matches.length === 1) {
          file = await canonicalProjectPath(root, matches[0]).catch(() => null)
        }
      }
      if (file) {
        return {
          relativePath: relative(root, file).split(sep).join('/'),
          line: link.line,
          column: link.column ?? 1
        }
      }
    }
  }
  return null
}
