import { createPRFileContentCache } from '@/components/github/pr-file-content-cache'

export { getPRFileContentCacheKey } from '@/components/github/pr-file-content-cache'
export const { loadPRFileContents, evictPRFileContentRequest } = createPRFileContentCache()
