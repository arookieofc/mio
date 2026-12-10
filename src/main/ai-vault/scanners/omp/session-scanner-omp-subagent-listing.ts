import { basename, extname, join } from 'node:path'
import type {
  AiVaultScanIssue,
  AiVaultSession,
  AiVaultSubagentListResult
} from '../../../../shared/ai-vault/contracts/ai-vault-types'
import { wslGatedStat } from '../../../native-chat/transcript-filesystem/wsl-transcript-fs-access'
import { recordSessionScanIssue, scanIssueTextFromError } from '../../parsing/session-scan-issues'
import { sessionIdFromFileName } from '../../parsing/session-scanner-accumulator'
import {
  parseSubagentTranscriptBatches,
  readSubagentTranscriptNames,
  SUBAGENT_FS_PRIORITY
} from '../session-scanner-subagent-listing'
import { parseMessageGraphSessionFile } from '../session-scanner-graph-parsers'
import {
  isOmpSubagentTranscriptFileName,
  ompArtifactDirFor
} from './session-scanner-omp-subagent-transcripts'

/** List pruned task transcripts on demand; keep parser imports out of the count module to avoid a cycle. */
export async function listOmpSubagentSessions(args: {
  parentFilePath: string
  platform?: NodeJS.Platform
}): Promise<AiVaultSubagentListResult> {
  const platform = args.platform ?? process.platform
  const issues: AiVaultScanIssue[] = []
  const artifactDir = ompArtifactDirFor(args.parentFilePath)

  const transcriptNames = await readSubagentTranscriptNames(
    artifactDir,
    'omp',
    isOmpSubagentTranscriptFileName,
    issues
  )
  if (transcriptNames.length === 0) {
    return { sessions: [], issues }
  }

  // Derive parent identity from the layout; the child transcript records its own distinct session ID.
  const parentSessionId = sessionIdFromFileName(args.parentFilePath)
  const sessions = await parseSubagentTranscriptBatches(transcriptNames, (name) =>
    parseOmpSubagentTranscript({ artifactDir, name, parentSessionId, platform, issues })
  )
  return { sessions, issues }
}

async function parseOmpSubagentTranscript(args: {
  artifactDir: string
  name: string
  parentSessionId: string
  platform: NodeJS.Platform
  issues: AiVaultScanIssue[]
}): Promise<AiVaultSession | null> {
  const filePath = join(args.artifactDir, args.name)
  try {
    const fileStat = await wslGatedStat(filePath, SUBAGENT_FS_PRIORITY)
    const session = await parseMessageGraphSessionFile(
      'omp',
      { path: filePath, mtimeMs: fileStat.mtimeMs, modifiedAt: fileStat.mtime.toISOString() },
      args.platform
    )
    if (!session) {
      return null
    }
    return {
      ...session,
      // The filename is the coordinator-assigned task label, preferable to the raw prompt fallback.
      title: basename(args.name, extname(args.name)),
      subagent: {
        parentSessionId: args.parentSessionId,
        agentType: null,
        // Parent logs provide no attributable per-child terminal status.
        status: null
      }
    }
  } catch (err) {
    recordSessionScanIssue(args.issues, {
      agent: 'omp',
      path: filePath,
      ...scanIssueTextFromError(err)
    })
    return null
  }
}
