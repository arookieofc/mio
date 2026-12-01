// The peer-mail `--file` upload: the same chunked agentSessionAttachment calls a desktop paste uses,
// driven through the paired worker's call transport. The fork's Tauri runtime keeps no Electron
// attachment IPC, so the buffer path lives next to its only caller.
import {
  AGENT_SESSION_ATTACHMENT_CHUNK_BYTES,
  agentSessionAttachmentUploadDestination,
  type AgentSessionAttachmentUploadCommitResult,
  type AgentSessionAttachmentUploadStartResult
} from '../../../../../../shared/agent-session/agent-session-attachments'

type PeerMailCall = (method: string, params: unknown) => Promise<unknown>

/** Store `buffer` in the chat the target names, in the chunks the append call accepts. */
export async function uploadPeerMailBuffer(
  call: PeerMailCall,
  target: string,
  name: string,
  buffer: Buffer
): Promise<AgentSessionAttachmentUploadCommitResult> {
  const { uploadId } = (await call('agentSessionAttachment.uploadStart', {
    ...agentSessionAttachmentUploadDestination(target),
    name,
    byteLength: buffer.byteLength
  })) as AgentSessionAttachmentUploadStartResult
  try {
    for (
      let offset = 0;
      offset < buffer.byteLength;
      offset += AGENT_SESSION_ATTACHMENT_CHUNK_BYTES
    ) {
      const slice = buffer.subarray(offset, offset + AGENT_SESSION_ATTACHMENT_CHUNK_BYTES)
      await call('agentSessionAttachment.uploadAppend', {
        uploadId,
        offset,
        contentBase64: slice.toString('base64')
      })
    }
    if (buffer.byteLength === 0) {
      await call('agentSessionAttachment.uploadAppend', { uploadId, offset: 0, contentBase64: '' })
    }
    return (await call('agentSessionAttachment.uploadCommit', {
      uploadId
    })) as AgentSessionAttachmentUploadCommitResult
  } catch (error) {
    await call('agentSessionAttachment.uploadAbort', { uploadId }).catch(() => {})
    throw error
  }
}
