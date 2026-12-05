import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runProcess } from '@mio/process-host'
import type { PipelineShellFileEvidence } from '../../../shared/automations/pipeline-runtime'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'

const MAX_OBSERVED_PATHS = 256
const OPEN_SYSCALLS = 'open,openat,openat2,creat'
const PRINT_OPENED_PATHS = String.raw`
  /^([0-9]+[[:space:]]+)?(open|openat|openat2|creat)\(/ &&
  !/O_(PATH|DIRECTORY)/ && match($0, / = [0-9]+<[^<>]+>$/) {
    absolute = substr($0, RSTART, RLENGTH)
    sub(/^ = [0-9]+</, "", absolute)
    sub(/>$/, "", absolute)
    root = ENVIRON["MIO_WORKFLOW_TRACE_ROOT"]
    if (index(absolute, root) != 1 || length(absolute) > 1024) next
    path = substr(absolute, length(root) + 1)
    if (path == "" || path ~ /[[:cntrl:]\\]/) next
    access = ($0 ~ /O_RDWR/) ? "rw" : ($0 ~ /O_WRONLY|O_TRUNC|O_CREAT|creat\(/) ? "w" : "r"
    record = access "\t" path
    if (!(record in seen)) {
      if (count >= limit) {
        if (!marked++) print "-"
        next
      }
      seen[record] = 1
      count++
      print record
    }
  }
`

export async function observeWorkflowShellFiles(
  spec: Parameters<typeof runProcess>[0],
  signal: AbortSignal
) {
  if (process.platform !== 'linux' || !spec.cwd) {
    return { result: await runProcess(spec, 'tail'), evidence: { state: 'unavailable' as const } }
  }

  const probe = await runProcess({
    program: 'strace',
    args: ['-qq', '-o', '/dev/null', '-e', `trace=${OPEN_SYSCALLS}`, '--', '/bin/true'],
    signal,
    timeoutMs: 2000
  }).catch(() => undefined)
  signal.throwIfAborted()
  if (probe?.code !== 0) {
    return { result: await runProcess(spec, 'tail'), evidence: { state: 'unavailable' as const } }
  }

  const root = `${(await realpath(spec.cwd)).replace(/\/$/, '')}/`
  const scratch = await mkdtemp(join(tmpdir(), 'mio-workflow-opens-'))
  const output = join(scratch, 'paths')
  try {
    const collector = `awk -v limit=${MAX_OBSERVED_PATHS} ${quotePosixShell(PRINT_OPENED_PATHS)} > ${quotePosixShell(output)}`
    const result = await runProcess(
      {
        ...spec,
        program: 'strace',
        args: [
          '-f',
          '-qq',
          '-yy',
          '-e',
          `trace=${OPEN_SYSCALLS}`,
          '-o',
          `|${collector}`,
          '--',
          spec.program,
          ...(spec.args ?? [])
        ],
        env: { ...(spec.env ?? process.env), MIO_WORKFLOW_TRACE_ROOT: root },
        detached: true,
        terminationBarrier: 'wait-for-posix-group'
      },
      'tail'
    )
    const records = await readFile(output, 'utf8').catch(() => undefined)
    const evidence: PipelineShellFileEvidence =
      records !== undefined
        ? {
            state: 'observed',
            truncated: result.code === null || records.split('\n').includes('-'),
            opens: records.split('\n').flatMap((line) => {
              const access = /^(r|w|rw)\t(.+)$/.exec(line)
              return access
                ? [
                    {
                      path: access[2],
                      read: access[1].includes('r'),
                      write: access[1].includes('w')
                    }
                  ]
                : []
            })
          }
        : { state: 'unavailable' }
    return { result, evidence }
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}
