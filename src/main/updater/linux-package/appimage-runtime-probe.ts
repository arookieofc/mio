import { open, realpath, stat, type FileHandle } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  AppImageRuntimeIdentity,
  AppImageRuntimeIdentityInput
} from './appimage-runtime-identity'
import {
  APPIMAGE_HEADER_LENGTH,
  MIO_PACKAGE_MARKER_MAX_BYTES,
  PACKAGE_TYPE_MARKER_MAX_BYTES,
  hasExecutableAppImageHeader,
  isInside,
  isMioCompiledOutputMarker,
  resolveAppImageRuntimePaths
} from './appimage-runtime-evidence'

async function readExactAsync(handle: FileHandle, length: number): Promise<Buffer | null> {
  const bytes = Buffer.alloc(length)
  let offset = 0
  while (offset < length) {
    const { bytesRead } = await handle.read(bytes, offset, length - offset, offset)
    if (bytesRead === 0) {
      return null
    }
    offset += bytesRead
  }
  return bytes
}

async function inspectRegularFileAsync<T>(
  filePath: string,
  inspect: (handle: FileHandle) => Promise<T>
): Promise<T | null> {
  let handle: FileHandle | undefined
  try {
    handle = await open(filePath, 'r')
    if (!(await handle.stat()).isFile()) {
      return null
    }
    return await inspect(handle)
  } catch {
    return null
  } finally {
    await handle?.close().catch(() => {
      // Advisory cleanup must not override the verified inspection result.
    })
  }
}

async function hasAppImageHeaderAsync(appImagePath: string): Promise<boolean> {
  return (
    (await inspectRegularFileAsync(appImagePath, async (handle) => {
      const header = await readExactAsync(handle, APPIMAGE_HEADER_LENGTH)
      const stats = await handle.stat()
      return hasExecutableAppImageHeader(header, stats.mode)
    })) === true
  )
}

async function isExecutablePayloadFileAsync(
  runtimeRoot: string,
  filePath: string
): Promise<boolean> {
  try {
    const canonicalPath = await realpath(filePath)
    const stats = await stat(canonicalPath)
    return stats.isFile() && (stats.mode & 0o111) !== 0 && isInside(runtimeRoot, canonicalPath)
  } catch {
    return false
  }
}

async function readPayloadMarkerAsync(
  runtimeRoot: string,
  markerPath: string,
  maxBytes: number
): Promise<string | null> {
  try {
    const canonicalPath = await realpath(markerPath)
    if (!isInside(runtimeRoot, canonicalPath)) {
      return null
    }
    return await inspectRegularFileAsync(canonicalPath, async (handle) => {
      const stats = await handle.stat()
      if (stats.size === 0 || stats.size > maxBytes) {
        return null
      }
      return (await readExactAsync(handle, stats.size))?.toString('utf8') ?? null
    })
  } catch {
    return null
  }
}

async function hasAppImagePackageEvidenceAsync(
  runtimeRoot: string,
  resourcesPath: string
): Promise<boolean> {
  const packageType = await readPayloadMarkerAsync(
    runtimeRoot,
    join(resourcesPath, 'package-type'),
    PACKAGE_TYPE_MARKER_MAX_BYTES
  )
  if (packageType === 'AppImage') {
    return true
  }

  const content = await readPayloadMarkerAsync(
    runtimeRoot,
    join(resourcesPath, 'app.asar.unpacked', 'out', 'package.json'),
    MIO_PACKAGE_MARKER_MAX_BYTES
  )
  return isMioCompiledOutputMarker(content)
}

/** Async twin for main-thread callers; same identity checks, no event-loop block. */
export async function resolveAppImageRuntimeIdentityAsync(
  input: AppImageRuntimeIdentityInput = {}
): Promise<AppImageRuntimeIdentity | null> {
  const paths = resolveAppImageRuntimePaths(input)
  if (!paths || !(await hasAppImageHeaderAsync(paths.appImagePath))) {
    return null
  }

  const { appImagePath, runtimeRoot, execPath, resourcesPath } = paths
  try {
    const realRuntimeRoot = await realpath(runtimeRoot)
    if (
      (await realpath(resourcesPath)) !== join(realRuntimeRoot, 'resources') ||
      !(await isExecutablePayloadFileAsync(realRuntimeRoot, execPath)) ||
      !(await isExecutablePayloadFileAsync(realRuntimeRoot, join(runtimeRoot, 'AppRun'))) ||
      !(await hasAppImagePackageEvidenceAsync(realRuntimeRoot, resourcesPath))
    ) {
      return null
    }
  } catch {
    return null
  }

  return { appImagePath }
}
