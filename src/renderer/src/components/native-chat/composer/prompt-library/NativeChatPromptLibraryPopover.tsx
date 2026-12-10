import { useMemo, useState } from 'react'
import { Plus, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { useNativeChatPickerFocusReturn } from '../focus/native-chat-picker-focus-return'
import {
  canInsertNativeChatPromptTemplate,
  fillNativeChatPromptTemplate,
  missingNativeChatPromptTemplateValues,
  parseNativeChatPromptTemplate
} from './prompt-template-parser'
import {
  builtInNativeChatPromptLibraryTemplates,
  deleteNativeChatPromptLibraryTemplate,
  readNativeChatPromptLibrary,
  saveNativeChatPromptLibraryTemplate
} from './prompt-library-storage'

type PromptLibraryPopoverProps = {
  disabled?: boolean
  focusComposer?: () => void
  /** Inserts at the draft's caret; false while the composer or IME owns the draft. */
  onInsert: (text: string) => boolean
}

const VARIABLE_LABELS: Readonly<Record<string, string>> = {
  target: 'Target',
  focus: 'Focus',
  constraints: 'Constraints',
  symptom: 'Symptom',
  environment: 'Environment',
  scope: 'Scope',
  goal: 'Goal',
  risks: 'Risks',
  from: 'From',
  to: 'To',
  audience: 'Audience',
  subject: 'Subject',
  depth: 'Depth'
}

/** Human labels for the built-ins; a custom template keeps its own key. */
function promptVariableLabel(key: string, t: Translate): string {
  const fallback = VARIABLE_LABELS[key]
  return fallback ? t(`components.native-chat.promptLibrary.variables.${key}`, fallback) : key
}

export function NativeChatPromptLibraryPopover({
  disabled = false,
  focusComposer,
  onInsert
}: PromptLibraryPopoverProps): React.JSX.Element {
  const t = useTranslate()
  useUiLanguageRevision()
  const { triggerRef, notePick, onInteractOutside, onCloseAutoFocus } =
    useNativeChatPickerFocusReturn(focusComposer, true)
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(() => readNativeChatPromptLibrary())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [valuesById, setValuesById] = useState<Record<string, Record<string, string>>>({})
  const [creating, setCreating] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftTemplate, setDraftTemplate] = useState('')

  const builtIn = useMemo(() => builtInNativeChatPromptLibraryTemplates(t), [t])
  const templates = useMemo(() => [...builtIn, ...custom], [builtIn, custom])
  const selected = templates.find((template) => template.id === selectedId) ?? templates[0]
  const parsed = useMemo(
    () => (selected ? parseNativeChatPromptTemplate(selected.template) : null),
    [selected]
  )
  const values = (selected && valuesById[selected.id]) ?? {}
  const missing = parsed ? missingNativeChatPromptTemplateValues(parsed, values) : []
  const preview = parsed ? fillNativeChatPromptTemplate(parsed, values) : ''
  const canInsert = parsed !== null && canInsertNativeChatPromptTemplate(parsed, values)

  const setValue = (key: string, value: string): void => {
    if (!selected) {
      return
    }
    setValuesById((all) => ({ ...all, [selected.id]: { ...all[selected.id], [key]: value } }))
  }

  const close = (): void => {
    setOpen(false)
    setCreating(false)
  }

  const insert = (): void => {
    if (!canInsert || !preview.trim()) {
      return
    }
    if (!onInsert(preview)) {
      return
    }
    notePick()
    close()
  }

  const saveDraft = (): void => {
    const next = saveNativeChatPromptLibraryTemplate(custom, {
      title: draftTitle,
      template: draftTemplate
    })
    setCustom(next)
    const created = next.at(-1)
    if (created && next.length > custom.length) {
      setSelectedId(created.id)
    }
    setDraftTitle('')
    setDraftTemplate('')
    setCreating(false)
  }

  const removeSelected = (): void => {
    if (!selected || selected.builtIn) {
      return
    }
    setCustom(deleteNativeChatPromptLibraryTemplate(custom, selected.id))
    setSelectedId(null)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setCreating(false)
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={t('components.native-chat.promptLibrary.open', 'Prompt library')}
          className="pointer-coarse:size-11"
        >
          <Sparkles className="size-4" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        collisionPadding={8}
        className={
          creating
            ? 'w-96 max-w-(--radix-popover-content-available-width)'
            : 'w-[min(34rem,calc(100vw_-_1rem))] max-w-(--radix-popover-content-available-width) @container/prompts'
        }
        // Why: the trigger is inside the composer; moving focus to the search field takes it from the draft.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={onInteractOutside}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
          <span className="text-sm font-medium text-foreground">
            {t('components.native-chat.promptLibrary.title', 'Prompts')}
          </span>
          <Button
            type="button"
            variant="ghost-muted"
            size="xs"
            aria-pressed={creating}
            onClick={() => setCreating(!creating)}
          >
            <Plus aria-hidden />
            {t('components.native-chat.promptLibrary.newTemplate', 'New')}
          </Button>
        </div>
        {creating ? (
          <NewTemplateForm
            title={draftTitle}
            template={draftTemplate}
            onTitle={setDraftTitle}
            onTemplate={setDraftTemplate}
            onCancel={() => setCreating(false)}
            onSave={saveDraft}
          />
        ) : (
          <div className="flex flex-col @min-[26rem]/prompts:flex-row">
            <div className="flex min-w-0 flex-col @min-[26rem]/prompts:w-44 @min-[26rem]/prompts:shrink-0 @min-[26rem]/prompts:border-r @min-[26rem]/prompts:border-border">
              <Command shouldFilter>
                <CommandInput
                  autoFocus
                  variant="menu"
                  placeholder={t(
                    'components.native-chat.promptLibrary.searchPlaceholder',
                    'Search prompts'
                  )}
                  aria-label={t('components.native-chat.promptLibrary.search', 'Search prompts')}
                />
                <CommandList className="max-h-40 @min-[26rem]/prompts:max-h-64">
                  <CommandEmpty>
                    {t('components.native-chat.promptLibrary.noMatches', 'No matching prompts')}
                  </CommandEmpty>
                  {templates.map((template) => (
                    <CommandItem
                      key={template.id}
                      value={`${template.title} ${template.description}`}
                      selection="current"
                      aria-current={template.id === selected?.id || undefined}
                      data-current={template.id === selected?.id || undefined}
                      onSelect={() => setSelectedId(template.id)}
                    >
                      <span className="truncate">{template.title}</span>
                    </CommandItem>
                  ))}
                </CommandList>
              </Command>
            </div>
            {selected && parsed ? (
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3">
                <div className="flex min-w-0 flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-foreground">{selected.title}</div>
                      {selected.description ? (
                        <p className="mt-0.5 text-2xs text-muted-foreground">
                          {selected.description}
                        </p>
                      ) : null}
                    </div>
                    {selected.builtIn ? null : (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost-muted"
                            size="icon-xs"
                            aria-label={t(
                              'components.native-chat.promptLibrary.deleteTemplate',
                              'Delete prompt'
                            )}
                            onClick={removeSelected}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="top" sideOffset={4}>
                          {t(
                            'components.native-chat.promptLibrary.deleteTemplate',
                            'Delete prompt'
                          )}
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                  {parsed.variables.length > 0 ? (
                    <div
                      className={
                        parsed.variables.length >= 2
                          ? 'grid grid-cols-2 gap-2'
                          : 'flex flex-col gap-2'
                      }
                    >
                      {parsed.variables.map((variable) => (
                        <label key={variable.key} className="flex min-w-0 flex-col gap-1">
                          <span className="truncate text-xs text-muted-foreground">
                            {promptVariableLabel(variable.key, t)}
                            {variable.optional
                              ? ` · ${t('components.native-chat.promptLibrary.optional', 'Optional')}`
                              : ''}
                          </span>
                          <Input
                            value={values[variable.key] ?? ''}
                            onChange={(event) => setValue(variable.key, event.target.value)}
                            className="h-8"
                          />
                        </label>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
                      {t('components.native-chat.promptLibrary.preview', 'Preview')}
                    </span>
                    <p className="max-h-24 overflow-y-auto scrollbar-sleek rounded-md border border-border/50 bg-muted/40 px-2.5 py-2 text-xs break-words whitespace-pre-wrap text-foreground">
                      {preview}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate text-2xs text-muted-foreground">
                    {missing.length > 0
                      ? t(
                          'components.native-chat.promptLibrary.fillRequired',
                          'Fill {{fields}} to insert',
                          { fields: missing.map((key) => promptVariableLabel(key, t)).join(', ') }
                        )
                      : t(
                          'components.native-chat.promptLibrary.ready',
                          'Ready to insert at the cursor'
                        )}
                  </span>
                  <Button type="button" size="sm" disabled={!canInsert} onClick={insert}>
                    {t('components.native-chat.promptLibrary.insert', 'Insert into draft')}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

function NewTemplateForm({
  title,
  template,
  onTitle,
  onTemplate,
  onCancel,
  onSave
}: {
  title: string
  template: string
  onTitle: (value: string) => void
  onTemplate: (value: string) => void
  onCancel: () => void
  onSave: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-3 p-3">
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t('components.native-chat.promptLibrary.name', 'Name')}
        </span>
        <Input
          value={title}
          autoFocus
          onChange={(event) => onTitle(event.target.value)}
          className="h-8"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t('components.native-chat.promptLibrary.template', 'Template')}
        </span>
        <Textarea
          value={template}
          rows={5}
          onChange={(event) => onTemplate(event.target.value)}
          className="max-h-48 min-h-24"
        />
        <span className="text-2xs text-muted-foreground">
          {t(
            'components.native-chat.promptLibrary.templateHint',
            'Use {{key}} for a required field and {{key?}} for an optional one.'
          )}
        </span>
      </label>
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!title.trim() || !template.trim()}
          onClick={onSave}
        >
          {t('components.native-chat.promptLibrary.saveTemplate', 'Save prompt')}
        </Button>
      </div>
    </div>
  )
}
