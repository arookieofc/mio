import type { ProjectTestCase } from '../../../shared/rpc-contract/editor/openidea-run'

const MAX_LINE = 64 * 1024
const MAX_ENTRIES = 4000
const MAX_DETAIL = 8192
const MAX_BUFFERED_DETAIL = 4 * 1024 * 1024

type Status = ProjectTestCase['status']
type Test = {
  name: string
  started: boolean
  status: Status | null
  durationMs: number | null
  detail: string
}
type Package = { tests: Map<string, Test>; result: Test }
export type GoTestResult = Omit<Test, 'started' | 'status'> & {
  packageName: string
  status: Status
}

const createTest = (name: string): Test => ({
  name,
  started: false,
  status: null,
  durationMs: null,
  detail: ''
})

function decodeGoEvent(line: string) {
  if (!line.startsWith('{')) {
    return null
  }
  try {
    const record: Partial<
      Record<'Package' | 'ImportPath' | 'Action' | 'Test' | 'Output' | 'Elapsed', unknown>
    > = JSON.parse(line)
    const { Action: action, Test: name, Output: output, Elapsed: elapsed } = record
    const packageName = record.Package ?? record.ImportPath
    if (
      typeof packageName !== 'string' ||
      !packageName ||
      packageName.length > 1024 ||
      typeof action !== 'string' ||
      (name !== undefined && (typeof name !== 'string' || name.length > 4096)) ||
      (output !== undefined && typeof output !== 'string')
    ) {
      return null
    }
    return { packageName, action, name, output, elapsed }
  } catch {
    return null
  }
}

export class GoTestEvents {
  private packages = new Map<string, Package>()
  private pending = ''
  private skippingLine = false
  private partial = false
  private entries = 0
  private remainingDetail = MAX_BUFFERED_DETAIL

  constructor(private readonly append: (text: string) => void) {}

  feed(text: string): void {
    const lines = text.split('\n')
    const last = lines.length - 1
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index]
      if (!this.skippingLine) {
        if (this.pending.length + line.length > MAX_LINE) {
          this.partial = true
          this.skippingLine = true
          this.append(this.pending + line)
          this.pending = ''
        } else {
          this.pending += line
        }
      } else {
        this.append(line)
      }
      if (index < last) {
        if (this.skippingLine) {
          this.append('\n')
        } else {
          this.record(this.pending, '\n')
        }
        this.pending = ''
        this.skippingLine = false
      }
    }
  }

  finish(code: number | null): { cases: GoTestResult[]; complete: boolean } {
    if (this.pending) {
      this.record(this.pending, '')
      this.pending = ''
    }
    const cases: GoTestResult[] = []
    let complete = !this.partial && this.packages.size > 0 && (code === 0 || code === 1)
    for (const [packageName, { result, tests }] of this.packages) {
      const parents = new Set<string>()
      const failedParents = new Set<string>()
      let hasFailure = false
      for (const test of tests.values()) {
        complete &&= test.started && test.status !== null
        hasFailure ||= test.status === 'failed'
        for (
          let slash = test.name.indexOf('/');
          slash >= 0;
          slash = test.name.indexOf('/', slash + 1)
        ) {
          const parent = test.name.slice(0, slash)
          if (!tests.has(parent)) {
            continue
          }
          parents.add(parent)
          if (test.status === 'failed') {
            failedParents.add(parent)
          }
        }
      }
      for (const test of tests.values()) {
        if (
          test.status &&
          (!parents.has(test.name) || (test.status === 'failed' && !failedParents.has(test.name)))
        ) {
          cases.push({ ...test, packageName, status: test.status })
        }
      }
      complete &&=
        result.started && result.status !== null && (result.status === 'failed') === hasFailure
      if (result.status && (!tests.size || (result.status === 'failed' && !hasFailure))) {
        cases.push({ ...result, packageName, status: result.status })
      }
    }
    return { cases, complete }
  }

  private record(line: string, newline: string): void {
    const event = decodeGoEvent(line)
    if (!event) {
      this.partial ||= Boolean(line.trim())
      this.append(line + newline)
      return
    }
    const { action, name, packageName, elapsed, output } = event
    if (output !== undefined) {
      this.append(output)
    }
    this.partial ||= action === 'build-fail'
    const test = this.test(packageName, name)
    if (!test) {
      return
    }
    switch (action) {
      case 'start':
      case 'run':
        this.partial ||= test.started
        test.started = true
        break
      case 'pass':
      case 'fail':
      case 'skip':
      case 'build-fail':
        this.partial ||= test.status !== null
        test.status = action === 'pass' ? 'passed' : action === 'skip' ? 'skipped' : 'failed'
        test.durationMs =
          typeof elapsed === 'number' && Number.isFinite(elapsed) && elapsed >= 0
            ? elapsed * 1000
            : null
        break
      default:
        if (output) {
          const detail = output.slice(
            0,
            Math.min(MAX_DETAIL - test.detail.length, this.remainingDetail)
          )
          test.detail += detail
          this.remainingDetail -= detail.length
        }
    }
  }

  private test(packageName: string, name: string | undefined): Test | null {
    let pkg = this.packages.get(packageName)
    if (!pkg) {
      if (!this.reserve()) {
        return null
      }
      pkg = { result: createTest(''), tests: new Map() }
      this.packages.set(packageName, pkg)
    }
    if (!name) {
      return pkg.result
    }
    let test = pkg.tests.get(name)
    if (!test) {
      if (!this.reserve()) {
        return null
      }
      test = createTest(name)
      pkg.tests.set(name, test)
    }
    return test
  }

  private reserve(): boolean {
    this.partial ||= this.entries >= MAX_ENTRIES
    if (this.entries >= MAX_ENTRIES) {
      return false
    }
    this.entries++
    return true
  }
}
