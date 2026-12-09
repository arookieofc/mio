import type { Translate } from '@/i18n/use-translate'
import { isRecord } from '../../../../../../shared/validation/is-record'

export type NativeChatPromptLibraryTemplate = {
  readonly id: string
  readonly title: string
  readonly description: string
  /** Placeholders read `{{key}}` (required) or `{{key?}}` (optional). */
  readonly template: string
  readonly builtIn: boolean
}

export const NATIVE_CHAT_PROMPT_LIBRARY_STORAGE_KEY = 'mio.nativeChat.promptTemplates.v1'
const MAX_CUSTOM_TEMPLATES = 50
const MAX_TITLE_LENGTH = 80
const MAX_TEMPLATE_LENGTH = 8000

type CustomTemplateRecord = { id: string; title: string; template: string }

export function builtInNativeChatPromptLibraryTemplates(
  t: Translate
): NativeChatPromptLibraryTemplate[] {
  return [
    {
      id: 'code-review',
      builtIn: true,
      title: t('components.native-chat.promptLibrary.templates.codeReview.title', 'Code review'),
      description: t(
        'components.native-chat.promptLibrary.templates.codeReview.description',
        'Review a change for regressions and propose a minimal fix.'
      ),
      template: t(
        'components.native-chat.promptLibrary.templates.codeReview.template',
        'Review {{target}} for {{focus}} regressions. List what breaks, then propose the smallest safe diff. {{constraints?}}'
      )
    },
    {
      id: 'bug-triage',
      builtIn: true,
      title: t('components.native-chat.promptLibrary.templates.bugTriage.title', 'Bug triage'),
      description: t(
        'components.native-chat.promptLibrary.templates.bugTriage.description',
        'Reproduce a bug before narrowing it to a cause.'
      ),
      template: t(
        'components.native-chat.promptLibrary.templates.bugTriage.template',
        'Triage this bug: {{symptom}}\n\nReproduce it with a failing test or command, then narrow it to the smallest cause. Do not change unrelated code. {{environment?}}'
      )
    },
    {
      id: 'refactor-plan',
      builtIn: true,
      title: t(
        'components.native-chat.promptLibrary.templates.refactorPlan.title',
        'Refactor plan'
      ),
      description: t(
        'components.native-chat.promptLibrary.templates.refactorPlan.description',
        'Plan a refactor in steps that keep the build green.'
      ),
      template: t(
        'components.native-chat.promptLibrary.templates.refactorPlan.template',
        'Plan a refactor of {{scope}} toward {{goal}}. Split it into steps that each keep the build green, and name the tests that prove each step. {{risks?}}'
      )
    },
    {
      id: 'release-summary',
      builtIn: true,
      title: t(
        'components.native-chat.promptLibrary.templates.releaseSummary.title',
        'Release summary'
      ),
      description: t(
        'components.native-chat.promptLibrary.templates.releaseSummary.description',
        'Summarize what changed between two refs.'
      ),
      template: t(
        'components.native-chat.promptLibrary.templates.releaseSummary.template',
        'Summarize the changes from {{from}} to {{to}} for people who use this project: new behavior, fixes and risks. Skip internal churn. {{audience?}}'
      )
    },
    {
      id: 'explain-code',
      builtIn: true,
      title: t('components.native-chat.promptLibrary.templates.explainCode.title', 'Explain code'),
      description: t(
        'components.native-chat.promptLibrary.templates.explainCode.description',
        'Walk through how a file or module works.'
      ),
      template: t(
        'components.native-chat.promptLibrary.templates.explainCode.template',
        'Explain how {{subject}} works: its parts, the data that flows between them, and the edge cases that matter. {{depth?}}'
      )
    }
  ]
}

function readString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.replace(/\r\n/g, '\n').trim()
  return trimmed && trimmed.length <= maxLength ? trimmed : null
}

/** Only well-formed records survive a hand-edited or stale store. */
export function readNativeChatPromptLibrary(
  storage: Storage | undefined = globalThis.localStorage
) {
  const empty: NativeChatPromptLibraryTemplate[] = []
  if (!storage) {
    return empty
  }
  let parsed: unknown
  try {
    const raw = storage.getItem(NATIVE_CHAT_PROMPT_LIBRARY_STORAGE_KEY)
    parsed = raw ? JSON.parse(raw) : null
  } catch {
    return empty
  }
  if (!Array.isArray(parsed)) {
    return empty
  }
  const seen = new Set<string>()
  const templates: NativeChatPromptLibraryTemplate[] = []
  for (const entry of parsed) {
    if (!isRecord(entry)) {
      continue
    }
    const id = readString(entry.id, 120)
    const title = readString(entry.title, MAX_TITLE_LENGTH)
    const template = readString(entry.template, MAX_TEMPLATE_LENGTH)
    if (!id || !title || !template || seen.has(id)) {
      continue
    }
    seen.add(id)
    templates.push({ id, title, description: '', template, builtIn: false })
    if (templates.length === MAX_CUSTOM_TEMPLATES) {
      break
    }
  }
  return templates
}

function writeNativeChatPromptLibrary(
  templates: readonly NativeChatPromptLibraryTemplate[],
  storage: Storage | undefined
): void {
  if (!storage) {
    return
  }
  try {
    storage.setItem(
      NATIVE_CHAT_PROMPT_LIBRARY_STORAGE_KEY,
      JSON.stringify(
        templates.map(({ id, title, template }): CustomTemplateRecord => ({ id, title, template }))
      )
    )
  } catch {
    // A full or blocked store keeps the template for this session only.
  }
}

export function saveNativeChatPromptLibraryTemplate(
  templates: readonly NativeChatPromptLibraryTemplate[],
  template: { title: string; template: string },
  storage: Storage | undefined = globalThis.localStorage
): NativeChatPromptLibraryTemplate[] {
  const title = readString(template.title, MAX_TITLE_LENGTH)
  const body = readString(template.template, MAX_TEMPLATE_LENGTH)
  if (!title || !body || templates.length >= MAX_CUSTOM_TEMPLATES) {
    return [...templates]
  }
  const id = `custom:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`
  const next = [...templates, { id, title, description: '', template: body, builtIn: false }]
  writeNativeChatPromptLibrary(next, storage)
  return next
}

export function deleteNativeChatPromptLibraryTemplate(
  templates: readonly NativeChatPromptLibraryTemplate[],
  id: string,
  storage: Storage | undefined = globalThis.localStorage
): NativeChatPromptLibraryTemplate[] {
  const next = templates.filter((template) => template.id !== id || template.builtIn)
  writeNativeChatPromptLibrary(next, storage)
  return next
}
