import { dirname, isAbsolute, relative, sep } from 'node:path'
import { Text } from '@codemirror/state'
import type { OpenIdeaSourceTest } from '../../../shared/rpc-contract/editor/openidea-run'
import {
  findSourceTestTargets,
  SOURCE_TEST_MAX_LENGTH,
  sourceTestLanguage
} from '../../../shared/editor/source-test-targets'
import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import { normalizeRuntimeRelativePath } from '../../runtime/files/paths/runtime-relative-paths'
import { canonicalProjectPath } from './openidea-project-path'
import { loadRunConfigs, type RunConfig } from './openidea-run-configs'
import type { startOpenIdeaServer } from './openidea-server'

async function closestTestConfig(
  root: string,
  path: string,
  kind: 'go' | 'pytest',
  candidates: readonly RunConfig[]
) {
  let closest: { config: RunConfig; cwd: string } | null = null
  for (const config of candidates) {
    if (
      !config.isTest ||
      !config.detected ||
      config.kind !== kind ||
      (kind === 'go' && !config.id.startsWith('go:test'))
    ) {
      continue
    }
    const cwd = await canonicalProjectPath(root, config.cwd ?? '.', true).catch(() => null)
    const inside = cwd && relative(cwd, path)
    if (
      cwd &&
      inside &&
      !isAbsolute(inside) &&
      !inside.startsWith(`..${sep}`) &&
      inside !== '..' &&
      (!closest || cwd.length > closest.cwd.length)
    ) {
      closest = { config, cwd }
    }
  }
  return closest
}

export async function loadSourceTestConfig(
  server: ReturnType<typeof startOpenIdeaServer>,
  root: string,
  test: OpenIdeaSourceTest,
  id: string
): Promise<RunConfig> {
  const relativePath = normalizeRuntimeRelativePath(test.relativePath, root)
  const path = await canonicalProjectPath(root, relativePath)
  const language = sourceTestLanguage(path)
  if (!language) {
    throw new Error('This file does not have a supported source test runner.')
  }
  const { buffer } = await readNodeFileWithinLimit(path, SOURCE_TEST_MAX_LENGTH, {
    regularFileOnly: true
  })
  const doc = Text.of(buffer.toString('utf8').split(/\r\n?|\n/u))
  const target = findSourceTestTargets(language, doc.toString()).find(
    ({ name, from }) => name === test.name && doc.lineAt(from).number === test.line
  )
  if (!target) {
    throw new Error('The test has changed on disk. Save the source file and try again.')
  }

  const configs = await loadRunConfigs(server)
  const base = await closestTestConfig(
    root,
    path,
    language,
    configs.map(({ config }) => config)
  )
  if (!base) {
    throw new Error(
      language === 'go'
        ? 'No Go test configuration was found for this file.'
        : 'No pytest configuration was found for this file.'
    )
  }
  const { config, cwd } = base
  if (language === 'go') {
    return {
      ...config,
      id,
      name: target.name,
      cwd: dirname(path),
      args: ['test', '-v', '-count=1', '-run', `^${target.name}$`, '.']
    }
  }
  const nodePath = relative(cwd, path).split(sep).join('/')
  if (nodePath.includes('::')) {
    throw new Error('pytest cannot address a test in a path that contains ::.')
  }
  return {
    ...config,
    id,
    name: target.name,
    cwd,
    args: [...config.args, '-v', '--', `./${nodePath}::${target.name}`]
  }
}
