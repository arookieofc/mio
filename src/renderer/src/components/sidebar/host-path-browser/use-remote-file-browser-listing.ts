import { useCallback, useRef, useState } from 'react'
import { runWithFinally } from '@/lib/run-with-finally'
import { browseRuntimeServerDirectory } from '@/runtime/files/reads/runtime-server-directory-browser'
import { browseRuntimeSshDirectory } from '@/runtime/hosts/ssh/runtime-ssh-target-management'
import type { DirEntry } from './remote-file-browser-entry-actions'
import type { FilesystemPathFlavor } from '../../../../../shared/file-access/filesystem-path-flavor'

export type BrowseResult = {
  canCreateDirectory?: boolean
  resolvedPath: string
  entries: DirEntry[]
  pathFlavor: FilesystemPathFlavor
}

export type FetchListing = (dirPath: string) => Promise<BrowseResult>

export function useRemoteFileBrowserListing(
  targetId: string | undefined,
  runtimeEnvironmentId: string | undefined
) {
  const [listing, setListing] = useState<BrowseResult>({
    resolvedPath: '',
    entries: [],
    pathFlavor: 'posix'
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const genRef = useRef(0)
  const invalidateBrowseRequests = useCallback(() => {
    genRef.current++
  }, [])
  // Cache listings per picker so repeated segment resolution can reuse successful remote reads.
  const listingCacheRef = useRef<Map<string, BrowseResult>>(new Map())
  // Resolve the remote home once rather than guessing a host path.
  const homePathRef = useRef<string | null>(null)

  const fetchListing = useCallback(
    async (dirPath: string): Promise<BrowseResult> => {
      const cache = listingCacheRef.current
      const cached = cache.get(dirPath)
      if (cached) {
        return cached
      }
      // Why: with both set, the target is the server's own SSH host and only the server dials it.
      const result =
        targetId && runtimeEnvironmentId
          ? await browseRuntimeSshDirectory(runtimeEnvironmentId, targetId, dirPath)
          : targetId
            ? await window.api.ssh.browseDir({ targetId, dirPath })
            : await browseRuntimeServerDirectory(
                requireRuntimeEnvironmentId(runtimeEnvironmentId),
                dirPath
              )
      cache.set(result.resolvedPath, result)
      // Cache requested aliases too so repeated home/relative requests reuse the resolved listing.
      if (dirPath !== result.resolvedPath) {
        cache.set(dirPath, result)
      }
      return result
    },
    [runtimeEnvironmentId, targetId]
  )

  const loadDir = useCallback(
    async (dirPath: string) => {
      const gen = ++genRef.current
      setLoading(true)
      setError(null)
      await runWithFinally(
        async () => {
          try {
            const result = await fetchListing(dirPath)
            if (gen !== genRef.current) {
              return
            }
            setListing(result)
            // Only bare ~ resolves the home anchor; ~/sub must not replace it.
            if (dirPath === '~') {
              homePathRef.current = result.resolvedPath
            }
          } catch (err) {
            if (gen !== genRef.current) {
              return
            }
            setError(err instanceof Error ? err.message : String(err))
            setListing((previous) => ({ ...previous, entries: [] }))
          }
        },
        () => {
          if (gen === genRef.current) {
            setLoading(false)
          }
        }
      )
    },
    [fetchListing, homePathRef]
  )

  function invalidateCache() {
    // Discard aliases such as ~ and keep pending reads from refilling the new cache.
    listingCacheRef.current = new Map()
  }

  return {
    fetchListing,
    homePathRef,
    loadDir,
    listing,
    loading,
    error,
    invalidateBrowseRequests,
    invalidateCache
  }
}

function requireRuntimeEnvironmentId(runtimeEnvironmentId: string | undefined): string {
  if (!runtimeEnvironmentId) {
    throw new Error('Runtime environment is required')
  }
  return runtimeEnvironmentId
}
