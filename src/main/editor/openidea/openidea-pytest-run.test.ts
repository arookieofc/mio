import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { configurePytestFailureRun, instrumentPytestRun } from './openidea-pytest-run'

it('uses the exact failed parameter selector and refuses a report that targets another checkout', async () => {
  const parent = await realpath(await mkdtemp(join(tmpdir(), 'mio-pytest-selection-')))
  const root = join(parent, 'checkout')
  const config = {
    id: 'pytest',
    name: 'pytest',
    kind: 'pytest',
    command: 'pytest',
    isTest: true,
    args: [],
    detected: true
  }
  const instrumented = await mkdir(root).then(() => instrumentPytestRun(config, root))
  try {
    expect(instrumented).not.toBeNull()
    if (!instrumented) {
      throw new Error('pytest reporter not available')
    }
    await writeFile(join(root, 'test_price.py'), '')
    await writeFile(join(parent, 'test_other.py'), '')
    const failed = {
      location: 'test_price.py',
      line: 2,
      status: 'failed',
      durationMs: 5,
      detail: 'failure'
    }
    const writeReport = (ids: string[]) =>
      writeFile(
        instrumented.config.env.MIO_PYTEST_REPORT_FILE,
        JSON.stringify({
          root,
          complete: true,
          exitCode: 1,
          cases: ids.map((nodeId) => ({ ...failed, nodeId }))
        })
      )
    await writeReport(['test_price.py::test_price[two words::unit]'])
    const { failures } = await instrumented.read(1)
    expect(failures).not.toBeNull()
    if (!failures) {
      throw new Error('Expected a pytest failure selection')
    }
    expect((await configurePytestFailureRun(config, root, failures, 'rerun')).args).toEqual([
      '--',
      './test_price.py::test_price[two words::unit]'
    ])
    await writeReport(['test_price.py::test_price[valid]', '../test_other.py::test_external'])
    expect((await instrumented.read(1)).failures).toBeNull()
  } finally {
    await instrumented?.dispose()
    await rm(parent, { recursive: true, force: true })
  }
})
