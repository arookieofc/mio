import { useId, useMemo, useState } from 'react'
import { ChevronRight, Copy, Plus, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { copyTextWithToast } from '@/components/clipboard/copy-text-with-toast'
import { isImeCompositionKeyDown } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { insertNativeChatComposerDraftText } from '../../drafts/native-chat-composer-draft-insertion'
import { nativeChatComposerScopeDestination } from '../../composer/focus/native-chat-composer-destination'
import { cn } from '@/lib/class-names'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  nativeChatPlanRevisionHasEdits,
  nativeChatPlanRevisionPrompt,
  nativeChatPlanRevisionStepsFromText,
  type NativeChatPlanRevisionDraft as PlanRevisionDraftState,
  type NativeChatPlanRevisionStep,
  type NativeChatPlanStepDecision
} from './native-chat-plan-revision-model'

const DECISIONS: readonly NativeChatPlanStepDecision[] = ['keep', 'revise', 'skip']

function decisionLabel(decision: NativeChatPlanStepDecision, t: Translate): string {
  switch (decision) {
    case 'keep':
      return t('components.native-chat.planRevision.keep', 'Keep')
    case 'revise':
      return t('components.native-chat.planRevision.revise', 'Revise')
    case 'skip':
      return t('components.native-chat.planRevision.skip', 'Skip')
  }
}

function composerScopeOf(element: HTMLElement | null): string | null {
  const root = element?.closest('[data-native-chat-root]')
  const composer = root?.querySelector<HTMLElement>('[data-native-chat-composer-scope]')
  return composer?.dataset.nativeChatComposerScope ?? null
}

function StepDecisionRow({
  step,
  edit,
  onChange
}: {
  step: NativeChatPlanRevisionStep
  edit: { decision: NativeChatPlanStepDecision; note: string }
  onChange: (decision: NativeChatPlanStepDecision, note: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const noteId = useId()
  const annotated = edit.decision !== 'keep'
  return (
    <li className="py-2 first:pt-1 last:pb-1">
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1 pt-0.5 text-xs text-muted-foreground">{step.text}</span>
        <div
          role="group"
          aria-label={step.text}
          className="inline-flex shrink-0 items-center rounded-md border border-border/50 bg-muted/70 p-0.5"
        >
          {DECISIONS.map((decision) => (
            <button
              key={decision}
              type="button"
              aria-pressed={edit.decision === decision}
              onClick={() => onChange(decision, decision === 'keep' ? '' : edit.note)}
              className={cn(
                'rounded-sm px-1.5 py-0.5 text-2xs transition-colors motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                edit.decision === decision
                  ? 'bg-background font-medium text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {decisionLabel(decision, t)}
            </button>
          ))}
        </div>
      </div>
      {annotated ? (
        <>
          <label htmlFor={noteId} className="sr-only">
            {t('components.native-chat.planRevision.noteLabel', 'Why change or skip “{{step}}”', {
              step: step.text
            })}
          </label>
          <input
            id={noteId}
            type="text"
            value={edit.note}
            onChange={(event) => onChange(edit.decision, event.target.value)}
            placeholder={t(
              'components.native-chat.planRevision.notePlaceholder',
              'Why this step should change or go (optional)'
            )}
            className="mt-1.5 w-full rounded border border-border bg-background px-1.5 py-1 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          />
        </>
      ) : null}
    </li>
  )
}

/** Composes a revision request from a plan the person does not own; never edits the plan itself. */
export function NativeChatPlanRevisionDraft({
  planText,
  /** Wired where the chat can give text to its own composer; otherwise it is inserted or copied. */
  insertIntoComposer
}: {
  /** The plan notice's own Markdown; its list items become the editable steps. */
  planText: string
  /** Returns whether the chat took the text on its way into the draft. */
  insertIntoComposer?: (text: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const addedId = useId()
  const steps = useMemo(() => nativeChatPlanRevisionStepsFromText(planText), [planText])
  const [draft, setDraft] = useState<PlanRevisionDraftState>({
    steps,
    edits: [],
    addedSteps: []
  })
  // A revised plan is a new list: stale step ids and notes would describe steps that no longer exist.
  if (draft.steps !== steps && !sameSteps(draft.steps, steps)) {
    setDraft({ steps, edits: [], addedSteps: [] })
  }
  const [added, setAdded] = useState('')
  if (steps.length === 0) {
    return null
  }
  const editOf = (stepId: string): { decision: NativeChatPlanStepDecision; note: string } =>
    draft.edits.find((edit) => edit.stepId === stepId) ?? { decision: 'keep', note: '' }
  const setEdit = (stepId: string, decision: NativeChatPlanStepDecision, note: string): void =>
    setDraft((current) => ({
      ...current,
      edits: [
        ...current.edits.filter((edit) => edit.stepId !== stepId),
        { stepId, decision, note: decision === 'keep' ? '' : note }
      ]
    }))
  const addStep = (): void => {
    const text = added.trim()
    if (!text) {
      return
    }
    setDraft((current) => ({ ...current, addedSteps: [...current.addedSteps, text] }))
    setAdded('')
  }
  const prompt = nativeChatPlanRevisionPrompt(draft, t)
  const send = (event: React.MouseEvent<HTMLButtonElement>): void => {
    if (insertIntoComposer) {
      insertIntoComposer(prompt)
      return
    }
    const scope = composerScopeOf(event.currentTarget)
    if (scope !== null) {
      const composer = nativeChatComposerScopeDestination(scope)
      if (composer) {
        composer.appendText(prompt, { glow: true })
      } else {
        insertNativeChatComposerDraftText(scope, prompt)
      }
      return
    }
    void copyTextWithToast(
      prompt,
      t('components.native-chat.planRevision.copied', 'Revision request copied'),
      t('components.native-chat.planRevision.copyFailed', "Couldn't copy the revision request")
    )
  }
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="mt-1">
      <CollapsibleTrigger variant="chat" className="items-center">
        <ChevronRight
          aria-hidden
          className="size-3.5 shrink-0 transition-transform motion-reduce:transition-none group-data-[state=open]:rotate-90"
        />
        {t('components.native-chat.planRevision.suggestEdits', 'Suggest edits')}
      </CollapsibleTrigger>
      <CollapsibleContent animation="height">
        <div className="text-chat-foreground mt-1.5 rounded-lg border border-border bg-card/50 px-3 py-2.5">
          <p className="text-2xs text-muted-foreground">
            {t(
              'components.native-chat.planRevision.explainer',
              "This writes a revision request for the agent; it doesn't change the plan or approve running it."
            )}
          </p>
          <ul className="mt-2 divide-y divide-border/50">
            {steps.map((step) => (
              <StepDecisionRow
                key={step.id}
                step={step}
                edit={editOf(step.id)}
                onChange={(decision, note) => setEdit(step.id, decision, note)}
              />
            ))}
          </ul>
          {draft.addedSteps.length > 0 ? (
            <ul className="mt-1 space-y-0.5">
              {draft.addedSteps.map((step) => (
                <li key={step} className="text-xs text-muted-foreground">
                  {t('components.native-chat.planRevision.addedStep', 'Add: {{step}}', { step })}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-1.5 flex items-center gap-1">
            <label htmlFor={addedId} className="sr-only">
              {t('components.native-chat.planRevision.addPlaceholder', 'Add a step')}
            </label>
            <input
              id={addedId}
              type="text"
              value={added}
              onChange={(event) => setAdded(event.target.value)}
              onKeyDown={(event) => {
                // A confirming Enter belongs to the IME while it composes.
                if (event.key === 'Enter' && !isImeCompositionKeyDown(event)) {
                  event.preventDefault()
                  addStep()
                }
              }}
              placeholder={t('components.native-chat.planRevision.addPlaceholder', 'Add a step')}
              className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-1 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            />
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={!added.trim()}
              onClick={addStep}
            >
              <Plus aria-hidden className="size-3" />
              {t('components.native-chat.planRevision.add', 'Add')}
            </Button>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-border pt-1.5">
            <Button
              type="button"
              variant="secondary"
              size="xs"
              disabled={!nativeChatPlanRevisionHasEdits(draft)}
              onClick={send}
            >
              <Send aria-hidden className="size-3" />
              {t('components.native-chat.planRevision.sendToChat', 'Send to chat')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={!nativeChatPlanRevisionHasEdits(draft)}
              onClick={() =>
                void copyTextWithToast(
                  prompt,
                  t('components.native-chat.planRevision.copied', 'Revision request copied'),
                  t(
                    'components.native-chat.planRevision.copyFailed',
                    "Couldn't copy the revision request"
                  )
                )
              }
            >
              <Copy aria-hidden className="size-3" />
              {t('components.native-chat.planRevision.copy', 'Copy')}
            </Button>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

function sameSteps(
  left: readonly NativeChatPlanRevisionStep[],
  right: readonly NativeChatPlanRevisionStep[]
): boolean {
  return (
    left.length === right.length &&
    left.every((step, index) => step.id === right[index].id && step.text === right[index].text)
  )
}
