import { describe, expect, it } from 'vitest'
import {
  canInsertNativeChatPromptTemplate,
  fillNativeChatPromptTemplate,
  missingNativeChatPromptTemplateValues,
  parseNativeChatPromptTemplate
} from './prompt-template-parser'

describe('parseNativeChatPromptTemplate', () => {
  it('keeps required and optional placeholders apart in appearance order, one field per key', () => {
    const template = parseNativeChatPromptTemplate(
      'Review {{module}} for {{问题}}; keep {{module}} and {{note?}}.'
    )

    expect(template.segments).toEqual([
      { type: 'text', value: 'Review ' },
      { type: 'variable', key: 'module', optional: false },
      { type: 'text', value: ' for ' },
      { type: 'variable', key: '问题', optional: false },
      { type: 'text', value: '; keep ' },
      { type: 'variable', key: 'module', optional: false },
      { type: 'text', value: ' and ' },
      { type: 'variable', key: 'note', optional: true },
      { type: 'text', value: '.' }
    ])
    expect(template.variables).toEqual([
      { key: 'module', optional: false },
      { key: '问题', optional: false },
      { key: 'note', optional: true }
    ])
  })

  it('leaves text without placeholders as one text segment', () => {
    expect(parseNativeChatPromptTemplate('Summarize the diff.')).toEqual({
      segments: [{ type: 'text', value: 'Summarize the diff.' }],
      variables: []
    })
  })

  it('accepts ASCII and Unicode word characters, underscore and hyphen, and keeps unknown tokens literal', () => {
    const template = parseNativeChatPromptTemplate(
      '{{release_notes}} {{v1.2}} {{a-b}} {{x y}} {{{braced}}}'
    )

    expect(template.variables.map((variable) => variable.key)).toEqual(['release_notes', 'a-b'])
    expect(template.segments).toEqual([
      { type: 'variable', key: 'release_notes', optional: false },
      { type: 'text', value: ' {{v1.2}} ' },
      { type: 'variable', key: 'a-b', optional: false },
      { type: 'text', value: ' {{x y}} {{{braced}}}' }
    ])
  })
})

describe('fillNativeChatPromptTemplate', () => {
  it('inserts a template with no required placeholders unchanged', () => {
    const template = parseNativeChatPromptTemplate('Review the staged diff for regressions.')

    expect(canInsertNativeChatPromptTemplate(template, {})).toBe(true)
    expect(fillNativeChatPromptTemplate(template, {})).toBe(
      'Review the staged diff for regressions.'
    )
  })

  it('fills every occurrence of a repeated key and keeps an empty required token visible', () => {
    const template = parseNativeChatPromptTemplate('{{file}} and {{file}}; then {{task}}')

    expect(fillNativeChatPromptTemplate(template, { file: ' a.ts ' })).toBe(
      'a.ts and a.ts; then {{task}}'
    )
    expect(missingNativeChatPromptTemplateValues(template, { file: 'a.ts' })).toEqual(['task'])
  })

  it('collapses an empty optional token without leaving stray braces or double spaces', () => {
    const inline = parseNativeChatPromptTemplate('Review {{file}} {{note?}} now')
    expect(fillNativeChatPromptTemplate(inline, { file: 'a.ts' })).toBe('Review a.ts now')

    const lines = parseNativeChatPromptTemplate('Plan:\n- {{step}}\n- {{extra?}}\n- done')
    expect(fillNativeChatPromptTemplate(lines, { step: 'read' })).toBe('Plan:\n- read\n- done')
  })

  it('keeps the shape of a template whose optional value is filled', () => {
    const template = parseNativeChatPromptTemplate('Review {{file}} in {{scope?}} mode')

    expect(fillNativeChatPromptTemplate(template, { file: 'a.ts', scope: 'strict' })).toBe(
      'Review a.ts in strict mode'
    )
  })
})
