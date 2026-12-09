import { translate as translateEnglish } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'

export type NativeChatPlanRevisionStep = { id: string; text: string }

export type NativeChatPlanStepDecision = 'keep' | 'revise' | 'skip'

export type NativeChatPlanStepEdit = {
  stepId: string
  decision: NativeChatPlanStepDecision
  /** Why the step should change or go; only read for a revise or skip decision. */
  note: string
}

export type NativeChatPlanRevisionDraft = {
  steps: readonly NativeChatPlanRevisionStep[]
  edits: readonly NativeChatPlanStepEdit[]
  /** Steps the person suggests adding, in the order they typed them. */
  addedSteps: readonly string[]
}

/** Steps from a plan notice's own Markdown list; anything else is not a step. */
export function nativeChatPlanRevisionStepsFromText(
  text: string,
  limit = 40
): NativeChatPlanRevisionStep[] {
  const steps: NativeChatPlanRevisionStep[] = []
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s{0,3}(?:\d+[.)]|[-*+])\s+(.+)$/.exec(line)
    const step = match?.[1].trim()
    if (!step) {
      continue
    }
    steps.push({ id: `step-${steps.length}`, text: step })
    if (steps.length === limit) {
      break
    }
  }
  return steps
}

function trimmedNote(edit: NativeChatPlanStepEdit | undefined): string {
  return edit?.decision === 'revise' || edit?.decision === 'skip' ? edit.note.trim() : ''
}

/** True when the person changed a step or added one; a keep row alone asks for nothing. */
export function nativeChatPlanRevisionHasEdits(draft: NativeChatPlanRevisionDraft): boolean {
  if (draft.addedSteps.some((step) => step.trim())) {
    return true
  }
  return draft.steps.some((step) => {
    const edit = draft.edits.find((entry) => entry.stepId === step.id)
    return edit !== undefined && (edit.decision !== 'keep' || trimmedNote(edit) !== '')
  })
}

/**
 * The structured prompt the person sends: the provider's plan verbatim, then only the changes.
 * It asks for a revision and never claims the plan changed or that execution was approved.
 */
export function nativeChatPlanRevisionPrompt(
  draft: NativeChatPlanRevisionDraft,
  t: Translate = translateEnglish
): string {
  const lines = [
    t(
      'components.native-chat.planRevision.promptIntro',
      "Please revise this plan before it runs. Keep the current plan until you accept these edits, and don't start executing."
    )
  ]
  if (draft.steps.length > 0) {
    lines.push(
      '',
      t('components.native-chat.planRevision.promptCurrentPlan', 'Current plan:'),
      ...draft.steps.map((step, index) => `${index + 1}. ${step.text}`)
    )
  }
  const changes: string[] = []
  draft.steps.forEach((step, index) => {
    const edit = draft.edits.find((entry) => entry.stepId === step.id)
    const note = trimmedNote(edit)
    if (edit?.decision === 'revise') {
      changes.push(
        note
          ? t(
              'components.native-chat.planRevision.promptRevise',
              'Step {{number}} ({{step}}): revise — {{note}}',
              { number: index + 1, step: step.text, note }
            )
          : t(
              'components.native-chat.planRevision.promptReviseBare',
              'Step {{number}} ({{step}}): revise this step',
              { number: index + 1, step: step.text }
            )
      )
    } else if (edit?.decision === 'skip') {
      changes.push(
        note
          ? t(
              'components.native-chat.planRevision.promptSkip',
              'Step {{number}} ({{step}}): skip — {{note}}',
              { number: index + 1, step: step.text, note }
            )
          : t(
              'components.native-chat.planRevision.promptSkipBare',
              'Step {{number}} ({{step}}): skip this step',
              { number: index + 1, step: step.text }
            )
      )
    }
  })
  for (const added of draft.addedSteps) {
    const step = added.trim()
    if (step) {
      changes.push(
        t('components.native-chat.planRevision.promptAdd', 'Add a step: {{step}}', { step })
      )
    }
  }
  if (changes.length > 0) {
    lines.push(
      '',
      t('components.native-chat.planRevision.promptChanges', 'Requested changes:'),
      ...changes.map((change) => `- ${change}`)
    )
  }
  return lines.join('\n')
}
