import { useState, type KeyboardEventHandler } from 'react'
import { useTranslate } from '@/i18n/use-translate'

type ConditionField = 'condition' | 'hitCondition' | 'logMessage'

export function useDebugBreakpointConditions(
  breakpoint?: Partial<Record<ConditionField, string | null>>
) {
  const [values, setValues] = useState({
    condition: breakpoint?.condition ?? '',
    hitCondition: breakpoint?.hitCondition ?? '',
    logMessage: breakpoint?.logMessage ?? ''
  })
  return {
    values,
    setField(field: ConditionField, value: string): void {
      setValues((previous) => ({ ...previous, [field]: value }))
    },
    readPatch() {
      return {
        condition: values.condition.trim() || null,
        hitCondition: values.hitCondition.trim() || null,
        logMessage: values.logMessage.trim() || null
      }
    }
  }
}

export function DebugBreakpointConditionFields({
  draft,
  onBlur,
  onKeyDown,
  focusField,
  showLog = true
}: {
  draft: ReturnType<typeof useDebugBreakpointConditions>
  onBlur: () => void
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>
  focusField?: 'condition' | 'logMessage'
  showLog?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const fields: { key: ConditionField; label: string; placeholder: string }[] = [
    {
      key: 'condition',
      label: t('auto.components.editor.debug.breakpointConditionLabel', 'Condition'),
      placeholder: t(
        'auto.components.editor.debug.breakpointConditionPlaceholder',
        'e.g. count > 10'
      )
    },
    {
      key: 'hitCondition',
      label: t('auto.components.editor.debug.breakpointHitCountLabel', 'Hit Count'),
      placeholder: t('auto.components.editor.debug.breakpointHitCountPlaceholder', 'e.g. 5 or >= 3')
    }
  ]
  if (showLog) {
    fields.push({
      key: 'logMessage',
      label: t('auto.components.editor.debug.breakpointLogMessageLabel', 'Log Message'),
      placeholder: t(
        'auto.components.editor.debug.breakpointLogMessagePlaceholder',
        'e.g. Value: {x}'
      )
    })
  }
  return (
    <>
      {fields.map(({ key, label, placeholder }) => (
        <label key={key} className="block space-y-1">
          <span className="block text-[11px] text-muted-foreground">{label}</span>
          <input
            type="text"
            autoFocus={key !== 'hitCondition' && focusField ? key === focusField : undefined}
            value={draft.values[key]}
            onChange={(event) => draft.setField(key, event.target.value)}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            className="h-7 w-full rounded border border-border/70 bg-background px-2 font-mono text-[11px] text-foreground outline-none focus:border-primary"
          />
        </label>
      ))}
    </>
  )
}
