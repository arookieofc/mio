export const editorTemplateLanguages = {
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  python: 'Python',
  go: 'Go',
  rust: 'Rust',
  java: 'Java'
} as const

export type EditorTemplateLanguage = keyof typeof editorTemplateLanguages

export type EditorLiveTemplate = {
  language: EditorTemplateLanguage
  abbreviation: string
  body: string
}

export type EditorLiveTemplateSettings = {
  editorLiveTemplates?: EditorLiveTemplate[]
  editorLiveTemplateTabExpansion?: boolean
  editorPostfixTemplatesEnabled?: boolean
}

export const MAX_EDITOR_LIVE_TEMPLATES = 100
export const MAX_EDITOR_TEMPLATE_ABBREVIATION = 32
export const MAX_EDITOR_TEMPLATE_BODY = 16_384

export const editorTemplateAbbreviation = /^[A-Za-z_][A-Za-z0-9_]{0,31}$/

export function isEditorTemplateLanguage(value: unknown): value is EditorTemplateLanguage {
  return typeof value === 'string' && Object.hasOwn(editorTemplateLanguages, value)
}

export function editorTemplateKey(template: Pick<EditorLiveTemplate, 'language' | 'abbreviation'>) {
  return `${template.language}:${template.abbreviation}`
}

export function readEditorLiveTemplates(value: unknown): EditorLiveTemplate[] {
  if (!Array.isArray(value)) {
    return []
  }
  const templates = new Map<string, EditorLiveTemplate>()
  for (const item of value.slice(0, MAX_EDITOR_LIVE_TEMPLATES)) {
    if (
      item &&
      typeof item === 'object' &&
      isEditorTemplateLanguage(item.language) &&
      typeof item.abbreviation === 'string' &&
      editorTemplateAbbreviation.test(item.abbreviation) &&
      typeof item.body === 'string' &&
      item.body.length <= MAX_EDITOR_TEMPLATE_BODY &&
      item.body.trim()
    ) {
      const template: EditorLiveTemplate = {
        language: item.language,
        abbreviation: item.abbreviation,
        body: item.body
      }
      templates.set(editorTemplateKey(template), template)
    }
  }
  return [...templates.values()]
}
