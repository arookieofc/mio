import type { ComponentProps } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Label } from '../../ui/label'
import { SettingsSegmentedControl } from '../form-controls/SettingsFormControls'
import { SearchableSetting } from '../section-layout/SearchableSetting'

type EditorSettingSearch = Pick<
  ComponentProps<typeof SearchableSetting>,
  'id' | 'title' | 'description' | 'keywords'
>
type EditorSegmentedSettingProps<Value extends string> = EditorSettingSearch &
  Pick<ComponentProps<typeof SettingsSegmentedControl<Value>>, 'value' | 'onChange' | 'options'>

export function EditorSegmentedSetting<Value extends string>({
  value,
  onChange,
  options,
  ...entry
}: EditorSegmentedSettingProps<Value>): React.JSX.Element {
  return (
    <SearchableSetting {...entry} className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 flex-1 space-y-0.5">
        <Label>{entry.title}</Label>
        <p className="text-xs text-muted-foreground">{entry.description}</p>
      </div>
      <SettingsSegmentedControl
        ariaLabel={entry.title}
        value={value}
        onChange={onChange}
        options={options}
      />
    </SearchableSetting>
  )
}

export function EditorOnOffSetting({
  enabled,
  onChange,
  ...entry
}: EditorSettingSearch & {
  enabled: boolean
  onChange: (enabled: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <EditorSegmentedSetting
      {...entry}
      value={enabled ? 'on' : 'off'}
      onChange={(option) => onChange(option === 'on')}
      options={[
        {
          value: 'off',
          label: t('auto.components.settings.GeneralEditorSettingsSection.bf16ef0af2', 'Off')
        },
        {
          value: 'on',
          label: t('auto.components.settings.GeneralEditorSettingsSection.3f6892f307', 'On')
        }
      ]}
    />
  )
}
