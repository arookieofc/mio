import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { NativeChatNoticeRow } from './NativeChatNoticeRow'
import type { NativeChatTextBlock } from '../../../../../../shared/native-chat/native-chat-types'

const at = Date.UTC(2026, 11, 8, 10, 24)

function claudePayload(): NativeChatTextBlock['providerFrame'] {
  const head = JSON.stringify({
    type: 'system',
    subtype: 'compact_boundary',
    compact_metadata: { trigger: 'auto', pre_tokens: 39_559, post_tokens: 6_204, duration_ms: 2400 }
  })
  return {
    provider: 'claude',
    kind: 'message:system:compact_boundary',
    payload: { head, byteLength: head.length, digest: 'fixture', truncated: false }
  }
}

function manualPayload(): NativeChatTextBlock['providerFrame'] {
  const head = JSON.stringify({
    type: 'system',
    subtype: 'compact_boundary',
    compact_metadata: { trigger: 'manual', duration_ms: 1400 }
  })
  return {
    provider: 'claude',
    kind: 'message:system:compact_boundary',
    payload: { head, byteLength: head.length, digest: 'fixture', truncated: false }
  }
}

function Surface({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="native-chat-appearance w-full space-y-3 bg-background p-4 text-chat-foreground">
      {children}
    </div>
  )
}

function Row({
  label,
  block,
  timestamp = at
}: {
  label: string
  block: NativeChatTextBlock
  timestamp?: number | null
}): React.JSX.Element {
  return (
    <div className="space-y-1">
      <div className="text-2xs text-chat-foreground-faint">{label}</div>
      <NativeChatNoticeRow block={block} timestamp={timestamp} />
    </div>
  )
}

export const states = defineFixture({
  width: 640,
  render: () => (
    <Surface>
      <Row
        label="Bare divider: host stored only the label"
        block={{ type: 'text', text: 'Context compacted', presentation: 'compaction' }}
      />
      <Row
        label="Reported receipt: trigger, tokens and duration"
        block={{
          type: 'text',
          text: 'Context compacted',
          presentation: 'compaction',
          providerFrame: claudePayload()
        }}
      />
      <Row
        label="Host summary words"
        block={{
          type: 'text',
          text: 'Context compacted\nFolded 12 turns about the billing retry queue.',
          presentation: 'compaction'
        }}
      />
      <Row
        label="Context cleared stays a plain rule"
        block={{ type: 'text', text: 'Context cleared', presentation: 'context-cleared' }}
      />
    </Surface>
  )
})

export const disclosed = defineFixture({
  width: 640,
  render: () => (
    <Surface>
      <Row
        label="Open disclosure: compression bar, pills and summary"
        block={{
          type: 'text',
          text: 'Context compacted\nFolded 12 turns about the billing retry queue.',
          presentation: 'compaction',
          providerFrame: claudePayload()
        }}
      />
    </Surface>
  ),
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')?.click()
  }
})

export const manualFallback = defineFixture({
  width: 640,
  render: () => (
    <Surface>
      <Row
        label="Open disclosure: manual compaction with no token counts"
        block={{
          type: 'text',
          text: 'Context compacted',
          presentation: 'compaction',
          providerFrame: manualPayload()
        }}
      />
      <Row
        label="Closed divider: no counts keeps the bare label"
        block={{ type: 'text', text: 'Context compacted', presentation: 'compaction' }}
      />
    </Surface>
  ),
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')?.click()
  }
})

export const focused = defineFixture({
  width: 640,
  render: () => (
    <Surface>
      <Row
        label="Keyboard focus"
        block={{ type: 'text', text: 'Context compacted', presentation: 'compaction' }}
      />
    </Surface>
  ),
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')?.focus()
  }
})
