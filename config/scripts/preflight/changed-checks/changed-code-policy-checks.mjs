import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const VAGUE_MODULE_SEGMENT = /(?:^|[-_.])(?:helpers|utils|common|misc|shared-stuff)(?:[-_.]|$)/i
const MODULE_FILE = /\.(?:[cm]?[jt]sx?|rs|py|go|java|kt|swift)$/i
const DESKTOP_APP_LAUNCH =
  /\b_?electron\s*\.\s*launch\s*\(|tauri\/scripts\/run-dev\.mjs|\btauri-driver\b/
const BACKGROUND_LAUNCH_ENV = /(?:MIO|ORCA)_BACKGROUND_LAUNCH/
const TEST_FOCUS_STEAL = /\.(?:show|showInactive|bringToFront)\s*\(|\bapp\.focus\s*\(/

export function overlapsAddedLines(startLine, endLine, ranges) {
  return ranges.some((range) => startLine <= range.end && endLine >= range.start)
}

export function findVagueModuleNames(files) {
  return files
    .filter(
      (file) =>
        MODULE_FILE.test(file) && file.split('/').some((part) => VAGUE_MODULE_SEGMENT.test(part))
    )
    .map((file) => ({
      filename: file,
      code: 'mio(module-naming)',
      message:
        'Name new modules after their domain responsibility, not helpers/utils/common/misc/shared-stuff.',
      labels: [{ span: { line: 1 } }]
    }))
}

export function findBackgroundLaunchViolations(root, rangesByFile) {
  const findings = []
  for (const [file, ranges] of rangesByFile) {
    const absolutePath = path.join(root, file)
    if (!existsSync(absolutePath)) {
      continue
    }
    const source = readFileSync(absolutePath, 'utf8')
    if (BACKGROUND_LAUNCH_ENV.test(source)) {
      continue
    }
    source.split(/\r?\n/).forEach((text, index) => {
      const line = index + 1
      if (DESKTOP_APP_LAUNCH.test(text) && overlapsAddedLines(line, line, ranges)) {
        findings.push({
          filename: file,
          code: 'mio(background-launch)',
          message: 'Pass MIO_BACKGROUND_LAUNCH=1 to agent-launched desktop apps.',
          labels: [{ span: { line } }]
        })
      }
    })
  }
  return findings
}

export function findTestFocusStealViolations(root, rangesByFile) {
  const findings = []
  for (const [file, ranges] of rangesByFile) {
    if (!file.startsWith('tests/')) {
      continue
    }
    const absolutePath = path.join(root, file)
    if (!existsSync(absolutePath)) {
      continue
    }
    readFileSync(absolutePath, 'utf8')
      .split(/\r?\n/)
      .forEach((text, index) => {
        const line = index + 1
        if (
          TEST_FOCUS_STEAL.test(text) &&
          !text.includes('FOCUS-TEST:') &&
          overlapsAddedLines(line, line, ranges)
        ) {
          findings.push({
            filename: file,
            code: 'mio(no-test-focus-steal)',
            message:
              'Never reveal or focus test windows on the desktop (use CDP on hidden WebView2/renderers, or mark isolated-display tests with `FOCUS-TEST:`).',
            labels: [{ span: { line } }]
          })
        }
      })
  }
  return findings
}
