import type { ComputerProviderCapabilities } from './computer-use-runtime-types'

export type ComputerActionCapabilityMethod =
  | 'click'
  | 'performSecondaryAction'
  | 'scroll'
  | 'drag'
  | 'typeText'
  | 'pressKey'
  | 'hotkey'
  | 'pasteText'
  | 'setValue'

const ACTION_CAPABILITY_KEYS = {
  click: 'click',
  performSecondaryAction: 'performAction',
  scroll: 'scroll',
  drag: 'drag',
  typeText: 'typeText',
  pressKey: 'pressKey',
  hotkey: 'hotkey',
  pasteText: 'pasteText',
  setValue: 'setValue'
} as const satisfies Record<
  ComputerActionCapabilityMethod,
  keyof ComputerProviderCapabilities['supports']['actions']
>

export function computerActionCapabilityKey(
  method: ComputerActionCapabilityMethod
): keyof ComputerProviderCapabilities['supports']['actions'] {
  return ACTION_CAPABILITY_KEYS[method]
}
