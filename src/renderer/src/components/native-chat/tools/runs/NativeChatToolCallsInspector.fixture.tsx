import { useState } from 'react'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { NativeChatBlock } from '../../../../../../shared/native-chat/native-chat-types'
import { PortalContainerContext } from '../../../ui/portal-container-context'
import { NativeChatToolCallsInspector } from './NativeChatToolCallsInspector'

const blocks: NativeChatBlock[] = [
  {
    type: 'tool-call',
    name: 'mcp__github__search_code',
    input: { query: 'verifyWebhookSignature', paths: ['src/payments/'] },
    callId: 'call-1',
    mcpIdentity: { server: 'GitHub', tool: 'Search code' },
    state: 'completed',
    durationMs: 245
  },
  { type: 'tool-result', output: 'Found 4 matches in src/webhooks/stripe.ts:42' },
  {
    type: 'tool-call',
    name: 'Read',
    input: { file_path: 'src/webhooks/stripe.ts' },
    callId: 'call-2',
    state: 'completed',
    durationMs: 1800
  },
  { type: 'tool-result', output: 'export function verifyWebhookSignature() {}' },
  {
    type: 'tool-call',
    name: 'Bash',
    input: { command: 'pnpm test src/webhooks' },
    callId: 'call-3',
    state: 'failed'
  },
  { type: 'tool-result', output: 'Tests failed: 1 of 18', isError: true },
  {
    type: 'tool-call',
    name: 'mcp__linear__list_issues',
    input: { team: 'Platform', limit: 5 },
    callId: 'call-4',
    mcpIdentity: { server: 'Linear', tool: 'List issues' },
    state: 'running'
  }
]

/** A transformed box stands in for the window, so the fixed dialog takes that width. */
function OpenInspector({ windowWidth }: { windowWidth: number }): React.JSX.Element {
  const [open, setOpen] = useState(true)
  const [box, setBox] = useState<HTMLElement | null>(null)
  return (
    <div
      ref={setBox}
      className="native-chat-appearance relative h-[520px] translate-x-0 p-4 [&_[data-slot=dialog-content]]:max-w-[calc(100%-2rem)]"
      style={{ width: windowWidth }}
    >
      {box ? (
        <PortalContainerContext.Provider value={box}>
          <NativeChatToolCallsInspector blocks={blocks} open={open} onOpenChange={setOpen} />
        </PortalContainerContext.Provider>
      ) : null}
    </div>
  )
}

export const open = defineFixture({
  width: 720,
  render: () => <OpenInspector windowWidth={720} />
})

export const narrow = defineFixture({
  width: 360,
  render: () => <OpenInspector windowWidth={360} />
})

/** The detail panel for a failed call, with its reported input and error output. */
export const selected = defineFixture({
  width: 720,
  render: () => <OpenInspector windowWidth={720} />,
  interact: async (frame) => {
    const row = [...frame.querySelectorAll<HTMLButtonElement>('tbody button')].find((button) =>
      button.textContent?.includes('Bash')
    )
    row?.click()
  }
})
