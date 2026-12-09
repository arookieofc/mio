const PLACEHOLDER = /(?<!\{)\{\{\s*([\p{L}\p{N}_-]+)(\?)?\s*\}\}(?!\})/gu
/** Survives the trim below so a slot's own spaces can be removed with it. */
const EMPTY_OPTIONAL = '\u0000'

export type NativeChatPromptTemplateSegment =
  | { readonly type: 'text'; readonly value: string }
  | { readonly type: 'variable'; readonly key: string; readonly optional: boolean }

export type NativeChatPromptTemplateVariable = {
  readonly key: string
  readonly optional: boolean
}

export type NativeChatPromptTemplate = {
  readonly segments: readonly NativeChatPromptTemplateSegment[]
  /** Unique placeholders in appearance order, so a repeated key gets one field. */
  readonly variables: readonly NativeChatPromptTemplateVariable[]
}

export type NativeChatPromptTemplateValues = Readonly<Record<string, string>>

/** Parse `{{key}}` and `{{key?}}`; whitespace inside the braces is tolerated. */
export function parseNativeChatPromptTemplate(template: string): NativeChatPromptTemplate {
  const segments: NativeChatPromptTemplateSegment[] = []
  const variables = new Map<string, NativeChatPromptTemplateVariable>()
  let cursor = 0

  for (const match of template.matchAll(PLACEHOLDER)) {
    const index = match.index ?? 0
    if (index > cursor) {
      segments.push({ type: 'text', value: template.slice(cursor, index) })
    }
    const key = match[1]
    const optional = match[2] === '?'
    const seen = variables.get(key)
    // One key, one field: the first required use decides the field.
    if (!seen || (seen.optional && !optional)) {
      variables.set(key, { key, optional })
    }
    segments.push({ type: 'variable', key, optional })
    cursor = index + match[0].length
  }
  if (cursor < template.length) {
    segments.push({ type: 'text', value: template.slice(cursor) })
  }
  return { segments, variables: [...variables.values()] }
}

export function missingNativeChatPromptTemplateValues(
  template: NativeChatPromptTemplate,
  values: NativeChatPromptTemplateValues
): string[] {
  return template.variables
    .filter((variable) => !variable.optional && !(values[variable.key] ?? '').trim())
    .map((variable) => variable.key)
}

/** A template with no required placeholders is ready as written. */
export function canInsertNativeChatPromptTemplate(
  template: NativeChatPromptTemplate,
  values: NativeChatPromptTemplateValues
): boolean {
  return missingNativeChatPromptTemplateValues(template, values).length === 0
}

/**
 * The text that goes into the draft: a filled value replaces its token, a required token left
 * empty stays visible, and an empty optional token leaves no stray braces or double spaces.
 */
export function fillNativeChatPromptTemplate(
  template: NativeChatPromptTemplate,
  values: NativeChatPromptTemplateValues
): string {
  let text = ''
  for (const segment of template.segments) {
    if (segment.type === 'text') {
      text += segment.value
      continue
    }
    const value = (values[segment.key] ?? '').trim()
    text += value || (segment.optional ? EMPTY_OPTIONAL : `{{${segment.key}}}`)
  }
  return removeEmptyOptionalSlots(text)
}

/** A slot alone on its line (or a bare bullet) takes the line; elsewhere it takes one space. */
function removeEmptyOptionalSlots(text: string): string {
  return text
    .split('\n')
    .flatMap((line) => {
      if (!line.includes(EMPTY_OPTIONAL)) {
        return [line]
      }
      const collapsed = collapseSlots(line)
      return /^[\t ]*(?:[-*+]|\d+[.)])?[\t ]*$/.test(collapsed) ? [] : [collapsed]
    })
    .join('\n')
}

function collapseSlots(line: string): string {
  let current = line
  while (current.includes(EMPTY_OPTIONAL)) {
    const slot = current.indexOf(EMPTY_OPTIONAL)
    const before = current.slice(0, slot).trimEnd()
    const after = current.slice(slot + EMPTY_OPTIONAL.length).trimStart()
    current = before && after ? `${before} ${after}` : before || after
  }
  return current
}
