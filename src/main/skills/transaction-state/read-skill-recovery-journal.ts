import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'

export async function readSkillRecoveryJournal<T>(
  journalPath: string,
  maxBytes: number,
  isJournal: (value: unknown) => value is T,
  invalidMessage: string
): Promise<T | null> {
  try {
    const value: unknown = JSON.parse(
      (await readNodeFileWithinLimit(journalPath, maxBytes)).buffer.toString('utf8')
    )
    if (!isJournal(value)) {
      throw new Error(invalidMessage)
    }
    return value
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}
