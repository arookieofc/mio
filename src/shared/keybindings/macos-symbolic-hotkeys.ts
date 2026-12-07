import { getEffectiveKeybindingsForDefinition } from './effective'
import { getKeybindingConflictIdentity } from './matching-key'
import { isDigitIndexActionId } from './definitions'
import type { KeybindingActionId, KeybindingDefinition, KeybindingOverrides } from './types'

export type MacDigitRowCode =
  | 'Digit1'
  | 'Digit2'
  | 'Digit3'
  | 'Digit4'
  | 'Digit5'
  | 'Digit6'
  | 'Digit7'
  | 'Digit8'
  | 'Digit9'

type MacCapturedChordModifiers = {
  meta: boolean
  control: boolean
  alt: boolean
  shift: boolean
}

export type MacCapturedDigitRowChord = MacCapturedChordModifiers & {
  code: MacDigitRowCode
}

export type MacCapturedDigitChord = MacCapturedChordModifiers & {
  digit: number
}

export type MacSystemHotkeyConflict = {
  actionId: KeybindingActionId
  binding: string
  capturedBindings: string[]
}

type LayoutBaseCharacterReader = (code: MacDigitRowCode) => string | undefined

export function resolveCapturedDigitChordsForLayout(
  chords: readonly MacCapturedDigitRowChord[],
  readBaseCharacter: LayoutBaseCharacterReader
): MacCapturedDigitChord[] {
  const resolved: MacCapturedDigitChord[] = []
  for (const { code, ...modifiers } of chords) {
    const character = readBaseCharacter(code)
    if (!character || !DIGIT_KEY_PATTERN.test(character)) {
      continue
    }
    resolved.push({ digit: Number(character), ...modifiers })
  }
  return resolved
}

function chordToBinding(chord: MacCapturedDigitChord): string {
  const parts: string[] = []
  if (chord.meta) {
    parts.push('Cmd')
  }
  if (chord.control) {
    parts.push('Ctrl')
  }
  if (chord.alt) {
    parts.push('Alt')
  }
  if (chord.shift) {
    parts.push('Shift')
  }
  parts.push(String(chord.digit))
  return parts.join('+')
}

const DIGIT_KEY_PATTERN = /^[1-9]$/

function candidateBindings(actionId: KeybindingActionId, binding: string): string[] {
  if (!isDigitIndexActionId(actionId)) {
    return [binding]
  }
  const parts = binding.split('+')
  if (!DIGIT_KEY_PATTERN.test(parts.at(-1) ?? '')) {
    return [binding]
  }
  return Array.from({ length: 9 }, (_, index) =>
    [...parts.slice(0, -1), String(index + 1)].join('+')
  )
}

/** Finds Mio bindings intercepted by Mission Control. */
export function findMacSystemHotkeyConflicts(
  definitions: readonly KeybindingDefinition[],
  platform: NodeJS.Platform,
  overrides: KeybindingOverrides | undefined,
  capturedChords: readonly MacCapturedDigitChord[]
): MacSystemHotkeyConflict[] {
  if (capturedChords.length === 0) {
    return []
  }
  const capturedByIdentity = new Map<string, string>()
  for (const chord of capturedChords) {
    const captured = chordToBinding(chord)
    capturedByIdentity.set(getKeybindingConflictIdentity(captured, platform), captured)
  }
  const conflicts: MacSystemHotkeyConflict[] = []
  for (const definition of definitions) {
    for (const binding of getEffectiveKeybindingsForDefinition(definition, platform, overrides)) {
      const capturedBindings = candidateBindings(definition.id, binding)
        .map((candidate) =>
          capturedByIdentity.get(getKeybindingConflictIdentity(candidate, platform))
        )
        .filter((captured): captured is string => captured !== undefined)
      if (capturedBindings.length > 0) {
        conflicts.push({ actionId: definition.id, binding, capturedBindings })
      }
    }
  }
  return conflicts
}
