import { useRef, useState } from 'react'
import { Braces } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TextTooltip } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import {
  captureOpenIdeaSearchOwner,
  openIdeaSearchScope,
  type OpenIdeaSearchScope
} from './openidea-search-owner'
import { StructuralSearchDialog } from './StructuralSearchDialog'

export function StructuralSearchTrigger({ worktreeId }: { worktreeId: string }) {
  const t = useTranslate()
  const trigger = useRef<HTMLButtonElement>(null)
  const [dialog, setDialog] = useState<{ scope: OpenIdeaSearchScope | null; language?: string }>()
  const label = t('ideStructural.search', 'Structural Search')
  return (
    <>
      <TextTooltip text={label}>
        <Button
          ref={trigger}
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          aria-label={label}
          onClick={() => {
            const owner = captureOpenIdeaSearchOwner(worktreeId)
            const state = useAppStore.getState()
            const language = state.openFiles.find(
              (file) => file.id === state.activeFileId && file.worktreeId === worktreeId
            )?.language
            setDialog({ scope: owner ? openIdeaSearchScope(owner) : null, language })
          }}
        >
          <Braces />
        </Button>
      </TextTooltip>
      {dialog && (
        <StructuralSearchDialog
          scope={dialog.scope}
          initialLanguage={dialog.language}
          onClose={() => setDialog(undefined)}
          onRestoreFocus={() => trigger.current?.focus()}
        />
      )}
    </>
  )
}
