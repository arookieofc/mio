import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import { basename, dirname, extname, relative, sep } from 'node:path'
import {
  asRecord,
  parseJsoncObject
} from '../../../shared/workspace-setup/setup-script-import-parsers'
import { canonicalProjectPath } from './openidea-project-path'

export function expandWorkspaceString(value: string, variables: Map<string, string>) {
  return value.replace(/\$\{([^}]+)\}/g, (placeholder, name: string) => {
    const replacement = variables.get(name)
    if (replacement === undefined) {
      throw new Error(`Unsupported workspace variable: ${placeholder}`)
    }
    return replacement
  })
}

export function expandWorkspaceValue(value: unknown, variables: Map<string, string>): unknown {
  if (typeof value === 'string') {
    return expandWorkspaceString(value, variables)
  }
  if (Array.isArray(value)) {
    return value.map((item) => expandWorkspaceValue(item, variables))
  }
  const record = asRecord(value)
  return record
    ? Object.fromEntries(
        Object.entries(record).map(([k, v]) => [k, expandWorkspaceValue(v, variables)])
      )
    : value
}

export async function readWorkspaceConfiguration(root: string, name: 'tasks.json' | 'launch.json') {
  let text: string
  try {
    const path = await canonicalProjectPath(root, `.vscode/${name}`)
    const { buffer } = await readNodeFileWithinLimit(path, 512 * 1024, { regularFileOnly: true })
    text = buffer.toString('utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
  return parseJsoncObject(text)
}

export function workspaceVariables(root: string, file?: string): Map<string, string> {
  const variables = new Map(
    Object.entries({
      workspaceFolder: root,
      workspaceRoot: root,
      workspaceFolderBasename: basename(root),
      pathSeparator: sep,
      '/': sep
    })
  )
  if (file) {
    for (const [key, value] of Object.entries({
      file,
      fileDirname: dirname(file),
      fileBasename: basename(file),
      fileBasenameNoExtension: basename(file, extname(file)),
      fileExtname: extname(file),
      relativeFile: relative(root, file),
      relativeFileDirname: dirname(relative(root, file))
    })) {
      variables.set(key, value)
    }
  }
  return variables
}

export function hostConfiguration(record: Record<string, unknown>) {
  const platform =
    process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux'
  const { windows, linux, osx, ...base } = record
  const override = asRecord({ windows, linux, osx }[platform])
  const config = { ...base, ...override }
  if (override?.env) {
    config.env = { ...asRecord(base.env), ...asRecord(override.env) }
  }
  if (override?.options) {
    const original = asRecord(base.options),
      changed = asRecord(override.options)
    config.options = {
      ...original,
      ...changed,
      env: { ...asRecord(original?.env), ...asRecord(changed?.env) }
    }
  }
  return config
}
