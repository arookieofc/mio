import { consumeCompleteJsonlLines } from '../../parsing/session-scanner-jsonl-reader'
import { MAX_SESSION_TRANSCRIPT_RECORD_BYTES } from '../../transcripts/session-transcript-record-budget'
import type { AiVaultSession } from '../../../../shared/ai-vault/contracts/ai-vault-types'

import {
  accumulatorFoldResumeState,
  createAccumulator,
  timestampIso,
  updateTimeline
} from '../../parsing/session-scanner-accumulator'
import { addSessionText } from '../../parsing/session-scanner-messages'
import { antigravityConversationIdFromTranscriptPath } from './session-scanner-antigravity-paths'
import { antigravityHistoryPromptHash } from './antigravity-history-prompt'
import type {
  FileWithMtime,
  ResumableSessionParseState,
  SessionAccumulator
} from '../../session-scanner-types'
import type { TranscriptMessageSink } from '../../transcripts/session-transcript-consumers'
import { extractString } from '../../../../shared/text/trimmed-string'
import { parseJsonObject } from '../../parsing/session-json-object'
import { normalizeTitleText } from '../../parsing/session-scanner-text-normalization'

export async function parseAntigravitySessionFile(
  file: FileWithMtime,
  platform: NodeJS.Platform = process.platform,
  messages?: TranscriptMessageSink
): Promise<AiVaultSession | null> {
  const state = createAntigravitySessionResumeState(file, messages)
  const read = await consumeCompleteJsonlLines({
    path: file.path,
    start: 0,
    onLine: (line) => state.consumeLine(line)
  })
  if (read.trailingPartialLine) {
    state.consumeLine(read.trailingPartialLine)
  }
  return state.finalize(platform)
}

export function createAntigravitySessionResumeState(
  file: FileWithMtime,
  messages?: TranscriptMessageSink
): ResumableSessionParseState {
  const sessionId = antigravityConversationIdFromTranscriptPath(file.path) ?? ''
  // Transcripts lack cwd/model; enrich cwd conservatively from history rather than unstable binary stores.
  return accumulatorFoldResumeState(
    createAccumulator({ agent: 'antigravity', file, sessionId, messages }),
    consumeAntigravityRecordLine
  )
}

function consumeAntigravityRecordLine(accumulator: SessionAccumulator, line: string): void {
  if (Buffer.byteLength(line) > MAX_SESSION_TRANSCRIPT_RECORD_BYTES) {
    return
  }
  const record = parseJsonObject(line)
  if (!record) {
    return
  }

  updateTimeline(accumulator, record.created_at)
  const source = extractString(record.source)
  const type = extractString(record.type)
  const content = extractString(record.content)

  if (
    (source === 'USER_EXPLICIT' || source === 'USER') &&
    (type === 'USER_INPUT' || type === 'REQUEST')
  ) {
    const request = extractAntigravityUserRequest(content ?? '')
    if (!request) {
      return
    }
    accumulator.messageCount++
    if (accumulator.antigravityOpeningPrompt === undefined) {
      const hash = antigravityHistoryPromptHash(request)
      accumulator.antigravityOpeningPrompt = hash
        ? { hash, timestamp: timestampIso(record.created_at) }
        : null
    }
    accumulator.title ??= normalizeTitleText(request)
    addSessionText(accumulator, { role: 'user', text: request, timestamp: record.created_at })
    return
  }

  if (source === 'MODEL' && type === 'PLANNER_RESPONSE' && content) {
    accumulator.messageCount++
    addSessionText(accumulator, {
      role: 'assistant',
      text: content,
      timestamp: record.created_at
    })
  }
}

function extractAntigravityUserRequest(content: string): string | null {
  const opener = '<USER_REQUEST>'
  const startIndex = content.indexOf(opener)
  if (startIndex === -1) {
    return extractString(content)
  }
  const bodyStart = startIndex + opener.length
  const endIndex = content.indexOf('</USER_REQUEST>', bodyStart)
  return extractString(
    endIndex === -1 ? content.slice(bodyStart) : content.slice(bodyStart, endIndex)
  )
}
