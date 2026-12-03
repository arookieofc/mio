import { relative, sep } from 'node:path'
import { stripAnsiEscapeSequences } from '../../../shared/terminal/protocol/escape/ansi-escape-sequences'
import type {
  WorkspaceProblem,
  ProblemLocation
} from '../../../shared/rpc-contract/editor/openidea-problems'
import { canonicalProjectPath } from './openidea-project-path'
import type { TaskMatcher } from './openidea-problem-matcher'

export async function problemSource(root: string, item?: ProblemLocation) {
  if (!item) {
    return null
  }
  const file = await canonicalProjectPath(root, item.relativePath).catch(() => null)
  return file
    ? {
        relativePath: relative(root, file).split(sep).join('/'),
        line: item.line,
        column: item.column
      }
    : null
}
type Stream = 'stdout' | 'stderr'
export class TaskProblems {
  readonly items = new Map<number, WorkspaceProblem>()
  count = 0
  private nextIndex = 0
  private enabled = false
  begin(hasMatchers: boolean) {
    this.enabled ||= hasMatchers
  }
  get hasMatchers() {
    return this.enabled
  }

  listen(matchers: TaskMatcher[], ready: (errors: boolean) => void) {
    this.begin(matchers.length > 0)
    const states = matchers.map((m) => ({
      matcher: m,
      active: m.watch?.active ?? false,
      ready: false,
      errors: false,
      count: 0,
      items: new Set<number>()
    }))
    function allReady() {
      return states.every((s) => !s.matcher.watch || s.ready)
    }
    const receive = (raw: string) => {
      const text = stripAnsiEscapeSequences(raw).trimEnd()
      const starting = states.filter((state) => state.matcher.watch?.begin.matcher(text).find())
      if (starting.length) {
        for (const state of states) {
          if (state.matcher.watch && !starting.includes(state)) {
            continue
          }
          state.active = Boolean(state.matcher.watch)
          state.ready = false
          state.errors = false
          this.count -= state.count
          state.count = 0
          for (const index of state.items) {
            this.items.delete(index)
          }
          state.items.clear()
        }
      }
      let ended = false
      for (const state of states) {
        const { matcher } = state
        const watch = matcher.watch
        const item = matcher.parse(text)
        if (item) {
          this.count++
          state.count++
          state.errors ||= item.severity === 'error'
          if (this.items.size < 5000) {
            const index = this.nextIndex++
            this.items.set(index, { ...item, index })
            state.items.add(index)
          }
        }
        if (state.active && watch?.end.matcher(text).find()) {
          state.active = false
          state.ready = true
          ended = true
        }
      }
      if (ended && allReady()) {
        ready(states.some((s) => s.errors) || /\bFound [1-9]\d* errors?\./i.test(text))
      }
    }
    const streams = { stdout: { tail: '', skip: false }, stderr: { tail: '', skip: false } }
    function write(chunk: string, kind: Stream | 'system') {
      if (kind === 'system' || !states.length) {
        return
      }
      const stream = streams[kind]
      for (let at = 0; at < chunk.length;) {
        const newline = chunk.indexOf('\n', at)
        const end = newline === -1 ? chunk.length : newline
        if (end - at + stream.tail.length > 16384) {
          stream.tail = ''
          stream.skip = true
        }
        if (!stream.skip) {
          stream.tail += chunk.slice(at, end)
        }
        if (newline === -1) {
          break
        }
        if (!stream.skip) {
          receive(stream.tail)
        }
        stream.tail = ''
        stream.skip = false
        at = newline + 1
      }
    }
    return {
      write,
      finish: () => {
        for (const stream of Object.values(streams)) {
          if (stream.tail && !stream.skip) {
            receive(stream.tail)
          }
        }
      }
    }
  }
}
