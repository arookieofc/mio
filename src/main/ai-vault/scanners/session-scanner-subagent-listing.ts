import type {
  AiVaultAgent,
  AiVaultScanIssue,
  AiVaultSession
} from '../../../shared/ai-vault/contracts/ai-vault-types'
import { wslGatedReaddir } from '../../native-chat/transcript-filesystem/wsl-transcript-fs-access'
import { WslTranscriptFsError } from '../../native-chat/transcript-filesystem/wsl-transcript-fs-error'
import { recordSessionScanIssue, scanIssueTextFromError } from '../parsing/session-scan-issues'
import { sessionSortTime } from '../parsing/session-scanner-accumulator'

// Bound simultaneous streams to avoid stalling SSH/WSL reads.
const SUBAGENT_PARSE_CONCURRENCY = 8
// Bulk reads use scan priority, leaving the exact lane for live probes.
export const SUBAGENT_FS_PRIORITY = 'scan'

export async function readSubagentTranscriptNames(
  directory: string,
  agent: AiVaultAgent,
  isTranscript: (name: string, isFile: boolean) => boolean,
  issues: AiVaultScanIssue[]
): Promise<string[]> {
  let entries
  try {
    entries = await wslGatedReaddir(directory, SUBAGENT_FS_PRIORITY)
  } catch (error) {
    // Surface gate refusal so the panel can retry.
    if (error instanceof WslTranscriptFsError) {
      recordSessionScanIssue(issues, { agent, path: directory, ...scanIssueTextFromError(error) })
    }
    return []
  }
  return entries
    .filter((entry) => isTranscript(entry.name, entry.isFile()))
    .map((entry) => entry.name)
}

export async function parseSubagentTranscriptBatches(
  names: readonly string[],
  parse: (name: string) => Promise<AiVaultSession | null>
): Promise<AiVaultSession[]> {
  const parsed: (AiVaultSession | null)[] = []
  for (let index = 0; index < names.length; index += SUBAGENT_PARSE_CONCURRENCY) {
    const batch = names.slice(index, index + SUBAGENT_PARSE_CONCURRENCY)
    const results = await Promise.all(batch.map((name) => parse(name)))
    parsed.push(...results)
  }
  return parsed
    .filter((session): session is AiVaultSession => session !== null)
    .sort((left, right) => sessionSortTime(right) - sessionSortTime(left))
}
