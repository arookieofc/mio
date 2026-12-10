import type { CopyTranslate } from '../../i18n/english-translate'
import type { AutomationScheduleDescriptor } from './automation-schedules'

export function formatLocalizedAutomationSchedule(
  descriptor: AutomationScheduleDescriptor,
  t: CopyTranslate,
  format: {
    time(hour: number, minute: number): string
    weekday(dayOfWeek: number): string
  }
): string {
  if (descriptor.kind === 'invalid') {
    return t('auto.components.automations.automation.schedule.label.086a5a9fe2', 'Invalid schedule')
  }
  if (descriptor.kind === 'custom') {
    if (descriptor.expression) {
      return descriptor.expression
    }
    return t('auto.components.automations.automation.schedule.label.ba20c92073', 'Custom schedule')
  }
  if (descriptor.kind === 'hourly') {
    return t(
      'auto.components.automations.automation.schedule.label.a95afb7483',
      'Hourly at :{{minute}}',
      { minute: String(descriptor.minute).padStart(2, '0') }
    )
  }
  const time = format.time(descriptor.hour, descriptor.minute)
  if (descriptor.kind === 'daily') {
    return t(
      'auto.components.automations.automation.schedule.label.280ccd2701',
      'Daily at {{time}}',
      { time }
    )
  }
  if (descriptor.kind === 'weekdays') {
    return t(
      'auto.components.automations.automation.schedule.label.3f1422adc1',
      'Weekdays at {{time}}',
      { time }
    )
  }
  return t(
    'auto.components.automations.automation.schedule.label.cc71e252ba',
    '{{day}}s at {{time}}',
    { day: format.weekday(descriptor.dayOfWeek), time }
  )
}
