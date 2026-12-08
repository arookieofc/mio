import fs from 'node:fs/promises'
import path from 'node:path'

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts'])
const SKIP_PATH_PARTS = new Set(['.git', 'dist', 'node_modules', 'out', '__snapshots__', 'assets'])

export function localizationRelativePath(root, filePath) {
  return path.relative(root, filePath).split(path.sep).join('/')
}

export function hasSkippedLocalizationPathPart(relativePath) {
  return relativePath.split('/').some((part) => SKIP_PATH_PARTS.has(part))
}

function isLocalizationSourceFile(filePath) {
  return SOURCE_EXTENSIONS.has(path.extname(filePath))
}

export async function collectLocalizationSourceFiles(dir, isSkipped, options) {
  if (options?.allowFileRoots && isLocalizationSourceFile(dir)) {
    return isSkipped(dir) ? [] : [dir]
  }
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory() && !SKIP_PATH_PARTS.has(entry.name)) {
      files.push(...(await collectLocalizationSourceFiles(fullPath, isSkipped, options)))
    } else if (entry.isFile() && isLocalizationSourceFile(entry.name) && !isSkipped(fullPath)) {
      files.push(fullPath)
    }
  }
  return files
}
