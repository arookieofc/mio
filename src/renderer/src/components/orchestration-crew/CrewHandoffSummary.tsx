import { ArrowRightLeft, ChevronRight, Paperclip } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import type { CrewHandoff } from './crew-handoff-summary-model'

export function CrewHandoffSummary({
  handoff,
  defaultOpen,
  renderText
}: {
  handoff: CrewHandoff
  defaultOpen?: boolean
  renderText?: (text: string, kind: 'brief' | 'result') => React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const labels = {
    prompt: t('components.orchestrationCrew.handoff.prompt', 'Dispatched prompt'),
    task: t('components.orchestrationCrew.task', 'Task'),
    result: t('components.orchestrationCrew.handoff.result', 'Returned result'),
    error: t('components.orchestrationCrew.handoff.error', 'Reported error'),
    preview: t('components.orchestrationCrew.reply', 'Reply')
  }
  return (
    <Collapsible defaultOpen={defaultOpen} asChild>
      <Card size="disclosure" className="min-w-0 overflow-hidden">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="group flex w-full items-center gap-2 px-2.5 py-2 text-left text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <ChevronRight
              aria-hidden
              className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
            />
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <ArrowRightLeft aria-hidden className="size-3.5" />
            </span>
            {t('components.orchestrationCrew.handoff.title', 'Handoff summary')}
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <dl className="divide-y divide-border/50 border-t border-border/60">
            {(['brief', 'result'] as const).map((kind) => {
              const section = handoff[kind]
              return section ? (
                <div key={kind} className="min-w-0 space-y-1 px-3 py-2.5">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {labels[section.kind]}
                  </dt>
                  <dd className="text-sm [overflow-wrap:anywhere]">
                    {renderText ? (
                      renderText(section.text, kind)
                    ) : (
                      <p className="whitespace-pre-wrap">{section.text}</p>
                    )}
                  </dd>
                </div>
              ) : null
            })}
            {handoff.files.length ? (
              <div className="space-y-1 bg-muted/30 px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Paperclip aria-hidden className="size-3.5" />
                  {t('components.orchestrationCrew.handoff.references', 'Referenced files')}
                </dt>
                <dd>
                  <HandoffEntries entries={handoff.files} mono />
                </dd>
              </div>
            ) : null}
            {handoff.omitted.length ? (
              <div className="space-y-1 px-3 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">
                  {t('components.orchestrationCrew.handoff.omitted', 'Reported omissions')}
                </dt>
                <dd>
                  <HandoffEntries entries={handoff.omitted} />
                </dd>
              </div>
            ) : null}
          </dl>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

function HandoffEntries({
  entries,
  mono
}: {
  entries: readonly string[]
  mono?: boolean
}): React.JSX.Element {
  return (
    <ul className="space-y-1 pl-5 text-xs">
      {entries.map((entry) => (
        <li key={entry} className="list-disc [overflow-wrap:anywhere]">
          {mono ? <code className="font-mono">{entry}</code> : entry}
        </li>
      ))}
    </ul>
  )
}
