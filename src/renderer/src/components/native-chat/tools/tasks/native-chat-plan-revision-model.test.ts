import { expect, it } from 'vitest'
import type { TOptions } from 'i18next'
import type { Translate } from '@/i18n/use-translate'
import {
  nativeChatPlanRevisionHasEdits,
  nativeChatPlanRevisionPrompt,
  nativeChatPlanRevisionStepsFromText,
  type NativeChatPlanRevisionDraft
} from './native-chat-plan-revision-model'

/** Deterministic stand-in: the catalog is not loaded, so interpolate each fallback ourselves. */
const t: Translate = (_key: string, fallback: string, options?: TOptions): string => {
  if (!options) {
    return fallback
  }
  return Object.entries(options).reduce(
    (text, [name, value]) => text.replaceAll(`{{${name}}}`, String(value)),
    fallback
  )
}

const PLAN = `Here is the plan.

1. Read the parser
2. Add the fix
  - Keep the existing event
3. Update the tests

That should be enough.`

it('takes numbered and bulleted Markdown list items as the steps, in order', () => {
  expect(nativeChatPlanRevisionStepsFromText(PLAN)).toEqual([
    { id: 'step-0', text: 'Read the parser' },
    { id: 'step-1', text: 'Add the fix' },
    { id: 'step-2', text: 'Keep the existing event' },
    { id: 'step-3', text: 'Update the tests' }
  ])
})

it('caps a plan that lists more steps than a person could annotate', () => {
  const long = Array.from({ length: 50 }, (_, index) => `${index + 1}. Step ${index + 1}`).join(
    '\n'
  )
  expect(nativeChatPlanRevisionStepsFromText(long)).toHaveLength(40)
  expect(nativeChatPlanRevisionStepsFromText(long, 2)).toEqual([
    { id: 'step-0', text: 'Step 1' },
    { id: 'step-1', text: 'Step 2' }
  ])
})

it('finds no steps in prose that is not a list', () => {
  expect(nativeChatPlanRevisionStepsFromText('Just a sentence, not a plan.')).toEqual([])
})

it('reads the same steps from a plan a Windows host wrote with CRLF', () => {
  expect(nativeChatPlanRevisionStepsFromText('1. Read\r\n2. Fix\r\n')).toEqual([
    { id: 'step-0', text: 'Read' },
    { id: 'step-1', text: 'Fix' }
  ])
})

function draft(overrides: Partial<NativeChatPlanRevisionDraft> = {}): NativeChatPlanRevisionDraft {
  const steps = nativeChatPlanRevisionStepsFromText(PLAN)
  return { steps, edits: [], addedSteps: [], ...overrides }
}

it('treats an all-keep draft, or a note on a kept step, as nothing to send', () => {
  expect(nativeChatPlanRevisionHasEdits(draft())).toBe(false)
  expect(
    nativeChatPlanRevisionHasEdits(
      draft({
        edits: [
          { stepId: 'step-0', decision: 'keep', note: 'ignored' },
          { stepId: 'step-1', decision: 'keep', note: '' }
        ]
      })
    )
  ).toBe(false)
})

it('counts a revise, a skip, or an added step as an edit', () => {
  expect(
    nativeChatPlanRevisionHasEdits(
      draft({ edits: [{ stepId: 'step-1', decision: 'revise', note: '' }] })
    )
  ).toBe(true)
  expect(
    nativeChatPlanRevisionHasEdits(
      draft({ edits: [{ stepId: 'step-2', decision: 'skip', note: '' }] })
    )
  ).toBe(true)
  expect(nativeChatPlanRevisionHasEdits(draft({ addedSteps: ['Benchmark the change'] }))).toBe(true)
  expect(nativeChatPlanRevisionHasEdits(draft({ addedSteps: ['   '] }))).toBe(false)
})

it('writes the provider plan verbatim, then only the requested changes', () => {
  expect(
    nativeChatPlanRevisionPrompt(
      draft({
        edits: [
          { stepId: 'step-1', decision: 'revise', note: 'Cover the empty input' },
          { stepId: 'step-2', decision: 'skip', note: '' }
        ],
        addedSteps: ['Benchmark the change']
      }),
      t
    )
  ).toBe(
    [
      "Please revise this plan before it runs. Keep the current plan until you accept these edits, and don't start executing.",
      '',
      'Current plan:',
      '1. Read the parser',
      '2. Add the fix',
      '3. Keep the existing event',
      '4. Update the tests',
      '',
      'Requested changes:',
      '- Step 2 (Add the fix): revise — Cover the empty input',
      '- Step 3 (Keep the existing event): skip this step',
      '- Add a step: Benchmark the change'
    ].join('\n')
  )
})

it('asks for a bare revise without inventing a reason the person did not write', () => {
  const prompt = nativeChatPlanRevisionPrompt(
    draft({ edits: [{ stepId: 'step-3', decision: 'revise', note: '   ' }] }),
    t
  )
  expect(prompt).toContain('- Step 4 (Update the tests): revise this step')
  expect(prompt).not.toContain('—')
})

it('never claims the plan changed or was approved to run', () => {
  const prompt = nativeChatPlanRevisionPrompt(
    draft({ edits: [{ stepId: 'step-0', decision: 'skip', note: 'Duplicate' }] }),
    t
  )
  expect(prompt).toContain('Keep the current plan until you accept these edits')
  expect(prompt).not.toMatch(/approved|executing now|plan updated/i)
})
