import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { AppImageRuntimeIdentityInput } from './appimage-runtime-identity'

export const APPIMAGE_HEADER_LENGTH = 11
export const MIO_PACKAGE_MARKER_MAX_BYTES = 1_024
export const PACKAGE_TYPE_MARKER_MAX_BYTES = 32

function isAbsolutePath(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !value.includes('\0') && isAbsolute(value)
}

export function isInside(rootPath: string, candidatePath: string): boolean {
  const candidateRelative = relative(rootPath, candidatePath)
  return (
    candidateRelative.length > 0 &&
    candidateRelative !== '..' &&
    !candidateRelative.startsWith(`..${sep}`) &&
    !isAbsolute(candidateRelative)
  )
}

export function resolveAppImageRuntimePaths(input: AppImageRuntimeIdentityInput) {
  if ((input.platform ?? process.platform) !== 'linux') {
    return null
  }

  const environment = input.environment ?? process.env
  const appImagePath = environment.APPIMAGE
  const appDirPath = environment.APPDIR
  const execPath = input.execPath ?? process.execPath
  const resourcesPath = input.resourcesPath ?? process.resourcesPath
  if (
    !isAbsolutePath(appImagePath) ||
    !isAbsolutePath(appDirPath) ||
    !isAbsolutePath(execPath) ||
    !isAbsolutePath(resourcesPath)
  ) {
    return null
  }

  const runtimeRoot = resolve(appDirPath)
  if (
    resolve(dirname(execPath)) !== runtimeRoot ||
    resolve(resourcesPath) !== resolve(join(runtimeRoot, 'resources'))
  ) {
    return null
  }
  return { appImagePath, runtimeRoot, execPath, resourcesPath }
}

export function hasExecutableAppImageHeader(header: Buffer | null, mode: number): boolean {
  return (
    (mode & 0o111) !== 0 &&
    header?.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46])) === true &&
    header.subarray(8, 11).equals(Buffer.from([0x41, 0x49, 0x02]))
  )
}

export function isMioCompiledOutputMarker(content: string | null): boolean {
  try {
    const marker: unknown = JSON.parse(content ?? '')
    return (
      typeof marker === 'object' &&
      marker !== null &&
      'name' in marker &&
      marker.name === 'mio-compiled-output' &&
      'type' in marker &&
      marker.type === 'commonjs'
    )
  } catch {
    return false
  }
}
