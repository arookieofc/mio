import { defineFixture } from '../../component-fixtures/component-fixture'
import { InlineDiffSuggestionBlock } from './InlineDiffSuggestionBlock'

// Synthetic data only: invented code and callbacks.
const suggestion = [
  'const panel = useMemo(',
  '  () => buildPanelSettings({ compact: true }),',
  '  [buildPanelSettings]',
  ')',
  'return <SettingsPanel panel={panel} />'
].join('\n')

const before = [
  'const panel = buildPanelSettings({ compact: false })',
  'return <SettingsPanel panel={panel} />'
]

function Scene({
  withApply = false,
  previewResult = false
}: {
  withApply?: boolean
  previewResult?: boolean
}): React.JSX.Element {
  return (
    <div className="w-full bg-card p-3">
      <InlineDiffSuggestionBlock
        suggestion={suggestion}
        before={before}
        onApplySuggestion={withApply ? async () => true : undefined}
        onLayoutChange={() => {}}
      />
      {previewResult && (
        <InlineDiffSuggestionBlock
          suggestion="const count = items.length"
          before={['const count = items.filter(Boolean).length']}
        />
      )}
    </div>
  )
}

function stubClipboard(): void {
  Reflect.set(window.api, 'ui', {
    ...window.api.ui,
    writeClipboardText: async () => undefined
  })
}

const settle = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()))

export const dark = defineFixture({ width: 720, render: () => <Scene /> })

export const narrow = defineFixture({ width: 400, render: () => <Scene /> })

export const copiedAndApplied = defineFixture({
  width: 720,
  setup: stubClipboard,
  render: () => <Scene withApply />,
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-suggestion-copy]')?.click()
    await settle()
    frame.querySelector<HTMLButtonElement>('[data-suggestion-apply]')?.click()
    await settle()
  }
})

export const cleanPreview = defineFixture({
  width: 720,
  render: () => <Scene />,
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-suggestion-preview]')?.click()
    await settle()
  }
})
