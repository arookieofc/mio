import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type {
  FeatureWallSetupStep,
  FeatureWallSetupStepId
} from '../../../../../shared/feature-education/explore/feature-wall-setup-steps'
import type { FeatureWallSetupProgress } from './feature-wall-setup-progress'
import { getLocalizedFeatureWallSetupChecklistCopy } from './feature-wall-setup-checklist-localized-copy'

function SetupStepRow(props: {
  step: FeatureWallSetupStep
  done: boolean
  active: boolean
  ordinal: number
  onSelect: () => void
}): React.JSX.Element {
  const { step, done, active, ordinal, onSelect } = props
  const localizedStepCopy = getLocalizedFeatureWallSetupChecklistCopy(step)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'step' : undefined}
      className={cn(
        'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'bg-accent' : 'hover:bg-accent/60'
      )}
    >
      <span
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full border',
          done
            ? 'border-foreground bg-foreground text-background'
            : 'border-border text-muted-foreground'
        )}
      >
        {done ? (
          <Check className="size-3" strokeWidth={3} />
        ) : (
          <span className="text-[11px] tabular-nums">{ordinal}</span>
        )}
      </span>
      <span
        className={cn(
          'min-w-0 flex-1 text-sm leading-snug',
          active
            ? 'font-medium text-foreground'
            : done
              ? 'text-muted-foreground'
              : 'text-foreground'
        )}
      >
        {localizedStepCopy.name}
      </span>
    </button>
  )
}

export function FeatureWallSetupSection(props: {
  title: string
  steps: readonly FeatureWallSetupStep[]
  startOrdinal: number
  activeStepId: FeatureWallSetupStepId | null
  progress: FeatureWallSetupProgress
  onSelectStep: (id: FeatureWallSetupStepId) => void
  remainingOnly?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = useState<boolean>()
  const remaining = props.steps.filter((step) => !props.progress.stepDone[step.id]).length
  const isActive = props.steps.some((step) => step.id === props.activeStepId)
  const children = props.steps.map((step, index) =>
    props.remainingOnly && props.progress.stepDone[step.id] ? null : (
      <SetupStepRow
        key={step.id}
        step={step}
        done={props.progress.stepDone[step.id]}
        active={props.activeStepId === step.id}
        ordinal={props.startOrdinal + index}
        onSelect={() => props.onSelectStep(step.id)}
      />
    )
  )
  if (props.remainingOnly && remaining === 0) {
    return null
  }
  if (props.remainingOnly !== undefined) {
    return (
      <Collapsible
        asChild
        open={
          open ??
          (!props.progress.ready ||
            remaining > 0 ||
            (isActive && props.progress.coreDoneCount < props.progress.coreTotal))
        }
        onOpenChange={setOpen}
      >
        <section className="rounded-lg border border-border/60 bg-card/30">
          <h4>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="group flex min-h-8 w-full items-center gap-1.5 rounded-lg bg-muted/30 px-2.5 py-1.5 text-left text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <ChevronRight
                  aria-hidden
                  className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
                />
                <span className="min-w-0 flex-1">{props.title}</span>
                {props.progress.ready ? (
                  <span className="text-2xs text-muted-foreground tabular-nums">
                    {t('components.setupGuide.filter.remainingCount', '{{count}} remaining', {
                      count: remaining
                    })}
                  </span>
                ) : null}
              </button>
            </CollapsibleTrigger>
          </h4>
          <CollapsibleContent>
            <div className="space-y-0.5 border-t border-border/60 p-1">{children}</div>
          </CollapsibleContent>
        </section>
      </Collapsible>
    )
  }
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
          {props.title}
        </h4>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {props.steps.length - remaining}/{props.steps.length}
        </span>
      </div>
      <div className="space-y-0.5">{children}</div>
    </section>
  )
}
