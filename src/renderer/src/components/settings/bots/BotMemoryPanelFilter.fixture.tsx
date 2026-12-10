import { defineFixture } from '../../../component-fixtures/component-fixture'
import { BotMemoryPanel } from './BotMemoryPanel'

const file = {
  disk: [
    '# Memory',
    '- 2026-11-09 Deploy staging on Tuesdays · from: Slack, Release Engineering',
    '- 2026-11-07 Deploy only after the smoke checks pass · from: Release runbook',
    '- 2026-11-06 Keep a deploy rollback ready',
    '- 2026-11-05 Use Eastern time in incident updates'
  ].join('\n'),
  refresh: async () => {}
}

export const sourcedFacts = defineFixture({
  width: 420,
  render: () => (
    <BotMemoryPanel
      bot={{ hostId: 'local', id: 'release-manager' }}
      file={file}
      topics={['deploy-checklist.md', 'incident-timeline.md']}
    />
  ),
  interact: (frame) => {
    const input = frame.querySelector<HTMLInputElement>('input[type="search"]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'deploy')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    frame.querySelectorAll<HTMLButtonElement>('[data-slot="toggle-group-item"]')[1]!.click()
  }
})
