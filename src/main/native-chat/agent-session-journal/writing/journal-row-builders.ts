import '../projection/journal-item-echo'
import '../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { journalRowSchemaVersion } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import '../../../../shared/agent-session/journal/agent-session-journal-producer'
import '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import '../projection/journal-item-provenance'
import '../durable-rows/journal-row-schema'
import '../item-lifecycle/journal-payload-bounds'
import './journal-write-guards'
import '../context-epochs/journal-stop-turn-end'
import '../projection/journal-item-revision'
import './journal-lifecycle-mutation'

export function journalRowBase(
  epoch: string,
  seq: number,
  fence: number,
  ts: number,
  bodies: readonly { kind: string }[] = []
): { v: number; epoch: string; seq: number; fence: number; ts: number } {
  return { v: journalRowSchemaVersion(bodies), epoch, seq, fence, ts }
}
