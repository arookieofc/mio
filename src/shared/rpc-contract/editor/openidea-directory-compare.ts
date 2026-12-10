import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'

export const DIRECTORY_COMPARE_MODES = ['content', 'text', 'size', 'sizeAndTimestamp'] as const
export type DirectoryCompareMode = (typeof DIRECTORY_COMPARE_MODES)[number]
export type DirectoryCompareStatus = 'leftOnly' | 'rightOnly' | 'different' | 'equal'
export type DirectoryCompareKind = 'file' | 'dir' | 'symlink'
export type DirectoryCompareRow = {
  path: string
  status: DirectoryCompareStatus
  leftKind: DirectoryCompareKind | null
  rightKind: DirectoryCompareKind | null
}
export type DirectoryCompareResult =
  | { kind: 'compared'; rows: DirectoryCompareRow[] }
  | { kind: 'unavailable' | 'limitReached' }

export const OpenIdeaDirectoryCompareParams = lazyZodSchema(() => {
  const path = z.string().min(1).max(4096)
  return WorktreeSelector.extend({
    expectedRoot: path,
    left: path,
    right: path,
    mode: z.enum(DIRECTORY_COMPARE_MODES)
  })
})
