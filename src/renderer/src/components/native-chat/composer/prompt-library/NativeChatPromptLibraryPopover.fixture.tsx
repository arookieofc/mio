import { useState } from 'react'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { NativeChatPromptLibraryPopover } from './NativeChatPromptLibraryPopover'

function PopoverSurface(): React.JSX.Element {
  const [draft, setDraft] = useState('Review the staged diff')
  return (
    <div className="native-chat-appearance flex min-h-64 w-full flex-col justify-end bg-background p-4">
      <div className="rounded-xl border border-border bg-chat-composer-surface p-2">
        <div className="px-2 py-1 text-sm text-chat-foreground">{draft || 'Draft'}</div>
        <div className="flex items-center gap-1 pt-2">
          <NativeChatPromptLibraryPopover
            onInsert={(text) => {
              setDraft((current) => `${current} ${text}`)
              return true
            }}
          />
        </div>
      </div>
    </div>
  )
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const openTrigger = async (frame: HTMLElement): Promise<void> => {
  const trigger = frame.querySelector<HTMLButtonElement>('button[data-slot="popover-trigger"]')
  trigger?.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })
  )
  trigger?.click()
  await wait(300)
}

export const list = defineFixture({
  width: 560,
  render: () => <PopoverSurface />,
  interact: openTrigger
})

export const narrow = defineFixture({
  width: 420,
  render: () => <PopoverSurface />,
  interact: async (frame) => {
    await openTrigger(frame)
    // The harness viewport stays wide; constrain the surface so the container query stacks.
    const content = document.querySelector<HTMLElement>('[data-slot="popover-content"]')
    if (content) {
      content.style.width = '24rem'
    }
    await wait(100)
  }
})

export const variableForm = defineFixture({
  width: 560,
  render: () => <PopoverSurface />,
  interact: async (frame) => {
    await openTrigger(frame)
    document.querySelectorAll<HTMLElement>('[cmdk-item]')[1]?.click()
    await wait(100)
  }
})

export const createTemplate = defineFixture({
  width: 560,
  render: () => <PopoverSurface />,
  interact: async (frame) => {
    await openTrigger(frame)
    const create = document.querySelector<HTMLButtonElement>('button[aria-pressed]')
    create?.click()
    await wait(100)
  }
})
