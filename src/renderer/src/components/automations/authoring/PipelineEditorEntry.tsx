import { useState } from 'react'
import { Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetHeader } from '@/components/ui/sheet'
import { useTranslate } from '@/i18n/use-translate'
import type { AutomationDraft } from './AutomationEditorDialog'
import { PipelineGraphEditor } from './PipelineGraphEditor'
import { isBotAgent } from '../../../../../shared/bot-types'
import { botAutomationSetup } from '../../../../../shared/bots/bot-agent-setup'

export function PipelineEditorEntry({
  draft,
  onDraftChange
}: {
  draft: AutomationDraft
  onDraftChange: (update: (current: AutomationDraft) => AutomationDraft) => void
}) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mb-3 self-start"
        onClick={() => setOpen(true)}
      >
        <Workflow />
        {draft.pipeline
          ? t('automations.pipeline.edit', 'Edit workflow')
          : t('automations.pipeline.add', 'Add workflow nodes')}
      </Button>
      <SheetContent aria-describedby={undefined} className="w-full sm:max-w-6xl">
        <SheetHeader>
          <SheetTitle>{t('automations.pipeline.editor', 'Workflow editor')}</SheetTitle>
        </SheetHeader>
        {open && (
          <PipelineGraphEditor
            defaultAgent={
              draft.bot && isBotAgent(draft.agentId)
                ? botAutomationSetup({ ...draft.bot, runsIn: 'new' }, { agent: draft.agentId })
                    .agent
                : draft.agentId
            }
            initial={draft.pipeline}
            onApply={(pipeline) => {
              onDraftChange((current) => {
                if (!current.bot || !pipeline) {
                  return { ...current, pipeline }
                }
                return {
                  ...current,
                  pipeline,
                  bot: {
                    botId: current.bot.botId,
                    agentSetup: current.bot.agentSetup,
                    runsIn: 'new',
                    resultsTo: 'none'
                  }
                }
              })
              setOpen(false)
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
