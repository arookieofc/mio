import type { ToolSnapshot } from '../../listener-event'
import {
  deriveFallbackToolInputPreview,
  deriveToolInputPreview,
  hasAnyOwnField,
  toolUpdate
} from '../../tool-input-preview'
import {
  extractToolResponseText,
  readFirstString,
  setToolOutputMessage
} from '../../interactive-tool'

export function extractHermesToolFields(
  eventName: unknown,
  hookPayload: Record<string, unknown>
): ToolSnapshot {
  if (
    eventName === 'pre_tool_call' ||
    eventName === 'post_tool_call' ||
    eventName === 'pre_approval_request' ||
    eventName === 'post_approval_response'
  ) {
    const toolName =
      readFirstString(hookPayload, ['tool_name', 'name']) ??
      (eventName === 'pre_approval_request' || eventName === 'post_approval_response'
        ? 'approval'
        : undefined)
    const toolInput =
      deriveToolInputPreview(toolName, hookPayload.tool_input) ??
      deriveToolInputPreview(toolName, hookPayload.args) ??
      deriveToolInputPreview(toolName, hookPayload.input) ??
      // Why: Hermes has many tool names; fall back to obvious arg fields so a new name still shows a value, not a blank row.
      deriveFallbackToolInputPreview(hookPayload.tool_input) ??
      deriveFallbackToolInputPreview(hookPayload.args) ??
      deriveFallbackToolInputPreview(hookPayload.input) ??
      readFirstString(hookPayload, ['command', 'description'])
    const update: ToolSnapshot = toolUpdate(
      { toolName, toolInput },
      {
        hasToolInputField: hasAnyOwnField(hookPayload, [
          'tool_input',
          'args',
          'input',
          'command',
          'description'
        ])
      }
    )
    if (eventName === 'post_tool_call') {
      setToolOutputMessage(
        update,
        extractToolResponseText(hookPayload.result) ??
          extractToolResponseText(hookPayload.tool_response) ??
          extractToolResponseText(hookPayload.output)
      )
    }
    return update
  }
  if (eventName === 'post_llm_call') {
    const message = readFirstString(hookPayload, [
      'last_assistant_message',
      'assistant_response',
      'response_text'
    ])
    if (message) {
      return { lastAssistantMessage: message }
    }
  }
  return {}
}
