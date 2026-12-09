import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { NativeChatDisclosureContext } from '../disclosure/native-chat-disclosure-store'
import { NativeChatReasoningRow } from './NativeChatReasoningRow'

const openStore = {
  read: () => true,
  write: () => {},
  toolRunMeasurements: new Map()
}
const closedStore = {
  read: () => false,
  write: () => {},
  toolRunMeasurements: new Map()
}

const outline = [
  'I need to trace why invoice #INV-8841 double-posted during the retry spike.',
  '',
  '## Check the webhook retries',
  '',
  'The provider retried the same event three times within a minute.',
  '',
  '## Compare ledger writes',
  '',
  '1. Read the settlement log',
  '2. Compare idempotency keys',
  '3. Verify the unique index',
  '',
  '### Open question',
  '',
  'The retry burst is real, but the ledger still needs its own guard.'
].join('\n')

const message = {
  id: 'thought-outline',
  role: 'reasoning' as const,
  state: 'completed' as const,
  timestamp: 1_000,
  completedAt: 1_042_000,
  journalRevision: 1
}

function Row({ store }: { store: typeof openStore }) {
  return (
    <NativeChatDisclosureContext.Provider value={store}>
      <NativeChatReasoningRow message={message} markdown={outline} />
    </NativeChatDisclosureContext.Provider>
  )
}

/** A finished thought whose host recorded a span: duration + heading pills. */
export const outlineOpen = defineFixture({ width: 640, render: () => <Row store={openStore} /> })

export const outlineCollapsed = defineFixture({
  width: 640,
  render: () => <Row store={closedStore} />
})

export const narrow = defineFixture({ width: 340, render: () => <Row store={openStore} /> })
