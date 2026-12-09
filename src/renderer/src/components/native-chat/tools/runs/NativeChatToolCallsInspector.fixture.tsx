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
  },
  {
    type: 'tool-call',
    name: 'Glob',
    input: { pattern: 'src/rate-limit/**/*.ts' },
    callId: 'call-5',
    state: 'completed',
    durationMs: 62
  },
  { type: 'tool-result', output: 'src/rate-limit/bucket.ts\nsrc/rate-limit/redis-store.ts' },
  {
    type: 'tool-call',
    name: 'Edit',
    input: {
      file_path: 'src/rate-limit/redis-store.ts',
      old_string: 'INCR key',
      new_string: 'EVAL script'
    },
    callId: 'call-6',
    state: 'completed',
    durationMs: 340
  },
  { type: 'tool-result', output: 'Updated src/rate-limit/redis-store.ts' },
  {
    type: 'tool-call',
    name: 'Grep',
    input: { pattern: 'fixedWindow', path: 'src/' },
    callId: 'call-7',
    state: 'failed',
    endedAs: 'interrupted'
  },
  {
    type: 'tool-call',
    name: 'Bash',
    input: { command: 'pnpm lint src/rate-limit' },
    callId: 'call-8',
    state: 'completed',
    durationMs: 2400
  }
]

/** A transformed box stands in for the window, so the fixed dialog takes that width. */
function OpenInspector({
  windowWidth,
  windowHeight = 520
}: {
  windowWidth: number
  windowHeight?: number
}): React.JSX.Element {
  const [open, setOpen] = useState(true)
  const [box, setBox] = useState<HTMLElement | null>(null)
  return (
    <div
      ref={setBox}
      className="native-chat-appearance relative translate-x-0 p-4 [&_[data-slot=dialog-content]]:max-w-[calc(100%-2rem)]"
      style={{ width: windowWidth, height: windowHeight }}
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
  render: () => <OpenInspector windowWidth={720} windowHeight={640} />,
  interact: async (frame) => {
    const row = [...frame.querySelectorAll<HTMLButtonElement>('tbody button')].find((button) =>
      button.textContent?.includes('Bash')
    )
    row?.click()
  }
})

/** The activity matrix filtered to failed commands, with the matching rows left in the table. */
export const activityFiltered = defineFixture({
  width: 720,
  render: () => <OpenInspector windowWidth={720} />,
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-activity-cell="commands:failed"]')?.click()
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    if (
      !frame.querySelector('[data-activity-cell="commands:failed"]')?.getAttribute('aria-pressed')
    ) {
      throw new Error('The activity cell did not become active')
    }
  }
})
