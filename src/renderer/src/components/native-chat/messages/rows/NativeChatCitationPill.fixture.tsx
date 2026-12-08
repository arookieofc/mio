import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { normalizeNativeChatCitationSources } from './native-chat-citation-model'
import { NativeChatCitationPills } from './NativeChatCitationPill'

const sources = normalizeNativeChatCitationSources([
  {
    url: 'https://docs.example.com/security/encryption',
    title: 'Encryption Standard',
    quote: 'All customer payloads must enforce TLS 1.3 with automatic certificate rotation.'
  },
  { url: 'https://example.com/runbook', title: 'Key Management Runbook' },
  { path: 'docs/security/zero-retention.md' }
])

export const pills = defineFixture({
  width: 480,
  render: () => (
    <div className="native-chat-appearance p-4 text-sm text-chat-foreground">
      <p>
        Stored records are encrypted at rest with envelope encryption and keys rotated quarterly.
      </p>
      <NativeChatCitationPills sources={sources} />
    </div>
  )
})

export const openPopover = defineFixture({
  width: 480,
  render: () => (
    <div className="native-chat-appearance p-4 text-sm text-chat-foreground">
      <p>
        Stored records are encrypted at rest with envelope encryption and keys rotated quarterly.
      </p>
      <NativeChatCitationPills sources={sources} />
    </div>
  ),
  interact: async (frame) => {
    const trigger = frame.querySelector<HTMLButtonElement>('[data-native-chat-citation-pill]')
    trigger?.click()
  }
})
