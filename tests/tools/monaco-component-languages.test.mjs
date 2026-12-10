// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { TokenizationRegistry } from 'monaco-editor/esm/vs/editor/common/languages.js'
import { compile } from 'monaco-editor/esm/vs/editor/standalone/common/monarch/monarchCompile.js'
import { MonarchTokenizer } from 'monaco-editor/esm/vs/editor/standalone/common/monarch/monarchLexer.js'
import { language as javascript } from 'monaco-editor/esm/vs/basic-languages/javascript/javascript.js'
import { language as typescript } from 'monaco-editor/esm/vs/basic-languages/typescript/typescript.js'
import { language as html } from 'monaco-editor/esm/vs/basic-languages/html/html.js'
import { language as css } from 'monaco-editor/esm/vs/basic-languages/css/css.js'
import { language as scss } from 'monaco-editor/esm/vs/basic-languages/scss/scss.js'
import { language as less } from 'monaco-editor/esm/vs/basic-languages/less/less.js'
import { astroMonarchLanguage } from '../../src/renderer/src/lib/monaco-languages/register-astro'
import { svelteMonarchLanguage } from '../../src/renderer/src/lib/monaco-languages/register-svelte'
import { vueMonarchLanguage } from '../../src/renderer/src/lib/monaco-languages/register-vue'
import { MAX_TOKENIZATION_LINE_LENGTH } from '../../src/renderer/src/lib/monaco-languages/monarch-embed-entry-budget'

const definitions = {
  javascript,
  typescript,
  html,
  css,
  scss,
  less,
  astro: astroMonarchLanguage,
  svelte: svelteMonarchLanguage,
  vue: vueMonarchLanguage
}
const tokenizers = new Map()
const disposables = []
beforeAll(() => {
  for (const [language, definition] of Object.entries(definitions)) {
    const tokenizer = new MonarchTokenizer(
      {
        getLanguageIdByLanguageName: (name) => name,
        getLanguageIdByMimeType: () => null,
        isRegisteredLanguageId: (name) => name in definitions,
        requestBasicLanguageFeatures: () => {}
      },
      null,
      language,
      compile(language, definition),
      {
        getValue: () => MAX_TOKENIZATION_LINE_LENGTH,
        onDidChangeConfiguration: () => ({ dispose() {} })
      }
    )
    tokenizers.set(language, tokenizer)
    disposables.push(tokenizer, TokenizationRegistry.register(language, tokenizer))
  }
})
afterAll(() => disposables.toReversed().forEach((disposable) => disposable.dispose()))

function tokenize(language, source) {
  const tokenizer = tokenizers.get(language)
  let state = tokenizer.getInitialState()
  return source.split('\n').map((line) => {
    const result = tokenizer.tokenize(line, true, state)
    state = result.endState
    return {
      state,
      at: (text) => result.tokens.findLast((token) => token.offset <= line.indexOf(text))
    }
  })
}

describe.each(['astro', 'svelte', 'vue'])('%s component embedding', (language) => {
  it.each(['', 'lang="ts"', "lang='javascript'", 'lang=typescript', 'lang=unknown'])(
    'keeps script language selection and markup reentry for %s',
    (attribute) => {
      const expected =
        attribute.includes('javascript') ||
        (language === 'astro' && !attribute.includes('ts') && !attribute.includes('typescript'))
          ? 'javascript'
          : 'typescript'
      const lines = tokenize(
        language,
        `<script ${attribute}>\nconst value = true\n</script>\n<template><div>text</div></template>`
      )
      expect(lines[1].at('const')).toMatchObject({
        type: expected === 'javascript' ? 'keyword.js' : 'keyword.ts',
        language: expected
      })
      expect(lines[3].at('div').language).toBe('html')
    }
  )

  it.each(['css', 'scss', 'sass', 'less'])('restores HTML after a %s style block', (embedded) => {
    const lines = tokenize(
      language,
      `<style lang="${embedded}">\nbody { color: red; }\n</style>\n<template><div>text</div></template>`
    )
    expect(lines[1].at('color').language).toBe(embedded === 'sass' ? 'scss' : embedded)
    expect(lines[3].at('div').language).toBe('html')
  })

  it('handles self-closing tags and recovers embeds after oversized lines', () => {
    const lines = tokenize(
      language,
      `<script/><style/>\n<script>${'x'.repeat(600)}\nconst value = true\n</script>\n<template><div>text</div></template>`
    )
    expect(lines[2].at('const').language).toBe(language === 'astro' ? 'javascript' : 'typescript')
    expect(lines[4].at('div').language).toBe('html')
  })

  it('bounds repeated transitions without leaving the next line in a stale embed', () => {
    const lines = tokenize(
      language,
      `${'<script>const value = 1</script><style>body {}</style>'.repeat(200)}\n<template><div>text</div></template>`
    )
    expect(lines[1].at('div').language).toBe('html')
    expect(lines[1].state.stack.depth).toBeLessThanOrEqual(2)
  })
})

it('keeps Astro frontmatter and Svelte/Vue expressions language-specific', () => {
  const astro = tokenize('astro', '---\nconst value = true\n---\n<div>{value}</div>')
  expect(astro[1].at('const').language).toBe('typescript')
  expect(astro[3].at('value').language).toBe('typescript')
  const svelte = tokenize('svelte', '<div>{#if value}{value}{/if}</div>')
  expect(svelte[0].at('#if').type).toBe('keyword.control.svelte')
  const vue = tokenize('vue', '<template><div>{{ value }}</div></template>')
  expect(vue[0].at('value').language).toBe('typescript')
})
