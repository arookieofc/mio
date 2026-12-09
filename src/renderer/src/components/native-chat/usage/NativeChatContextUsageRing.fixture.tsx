import { defineFixture } from '../../../component-fixtures/component-fixture'
import { summarizeContextUsage } from '../../../../../shared/native-chat/native-chat-context-usage-summary'
import { NativeChatContextUsageRing } from './NativeChatContextUsageRing'

const usage = summarizeContextUsage({
  usedTokens: 607_700,
  windowTokens: 1_000_000,
  percentage: 61,
  estimated: false,
  categories: [
    { name: 'System prompt', tokens: 4_100 },
    { name: 'System tools', tokens: 8_900 },
    { name: 'MCP tools (deferred)', tokens: 542_000, deferred: true },
    { name: 'System tools (deferred)', tokens: 17_000, deferred: true },
    { name: 'Memory files', tokens: 5_700 },
    { name: 'Messages', tokens: 589_000 },
    { name: 'Free space', tokens: 359_300 },
    { name: 'Autocompact buffer', tokens: 33_000 }
  ]
})

export const deferredTools = defineFixture({
  width: 360,
  render: () => (
    <div className="flex h-96 items-end justify-end bg-background p-4">
      <NativeChatContextUsageRing usage={usage} />
    </div>
  ),
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('button[data-native-chat-context-usage]')?.click()
  }
})

export const deferredToolsMap = defineFixture({
  width: 360,
  render: () => (
    <div className="flex h-[30rem] items-end justify-end bg-background p-4">
      <NativeChatContextUsageRing usage={usage} />
    </div>
  ),
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('button[data-native-chat-context-usage]')?.click()
    await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)))
    frame.ownerDocument
      .querySelector<HTMLButtonElement>('button[data-context-usage-view-option="map"]')
      ?.click()
  }
})

const estimatedUsage = summarizeContextUsage({
  usedTokens: 412_000,
  windowTokens: 1_000_000,
  percentage: 41,
  estimated: true,
  categories: []
})

export const estimatedMap = defineFixture({
  width: 360,
  render: () => (
    <div className="flex h-[30rem] items-end justify-end bg-background p-4">
      <NativeChatContextUsageRing usage={estimatedUsage} />
    </div>
  ),
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('button[data-native-chat-context-usage]')?.click()
    await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)))
    frame.ownerDocument
      .querySelector<HTMLButtonElement>('button[data-context-usage-view-option="map"]')
      ?.click()
  }
})
