// The revision editor under a plan: closed at rest, then annotated and ready to send.
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { nativeChatAppearanceStyle } from '../../appearance/native-chat-appearance-style'
import { NativeChatPlanRevisionDraft } from './NativeChatPlanRevisionDraft'

const PLAN = `I'll fix the parser first, then the tests.

1. Reproduce the empty-input crash
2. Guard the parser entry point
3. Add a regression test
4. Run the parser suite`

export const collapsed = defineFixture({
  width: 560,
  render: () => (
    <div
      data-native-chat-root
      className="native-chat-appearance bg-chat-canvas p-4"
      style={nativeChatAppearanceStyle({})}
    >
      <NativeChatPlanRevisionDraft planText={PLAN} />
    </div>
  )
})

export const editing = defineFixture({
  width: 560,
  render: () => (
    <div
      data-native-chat-root
      className="native-chat-appearance bg-chat-canvas p-4"
      style={nativeChatAppearanceStyle({})}
    >
      <NativeChatPlanRevisionDraft planText={PLAN} />
    </div>
  ),
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')?.click()
  }
})

export const annotated = defineFixture({
  width: 560,
  render: () => (
    <div
      data-native-chat-root
      className="native-chat-appearance bg-chat-canvas p-4"
      style={nativeChatAppearanceStyle({})}
    >
      <NativeChatPlanRevisionDraft planText={PLAN} />
    </div>
  ),
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')?.click()
    await nextPaint()
    const rows = frame.querySelectorAll('[role="group"]')
    // Second step: Revise, then give the agent the reason.
    const revise = rows[1]?.querySelectorAll<HTMLButtonElement>('button')[1]
    revise?.click()
    await nextPaint()
    const note = rows[1]?.parentElement?.parentElement?.querySelector<HTMLInputElement>('input')
    if (note) {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setValue?.call(note, 'Cover the empty input')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    }
    // Fourth step: Skip it.
    rows[3]?.querySelectorAll<HTMLButtonElement>('button')[2]?.click()
    await nextPaint()
  }
})

function nextPaint(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  )
}
