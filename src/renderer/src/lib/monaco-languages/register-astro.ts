import type * as Monaco from 'monaco-editor'
import { restOfLineWithinEmbedBudget } from './monarch-embed-entry-budget'
import {
  createComponentBlockRules,
  createComponentBrackets,
  createComponentExpressionRules,
  createComponentLanguageConfiguration
} from './component-markup-rules'
import { createMonarchLanguageRegistration } from './monarch-language-registration'

export const astroMonarchLanguage: Monaco.languages.IMonarchLanguage = {
  defaultToken: '',
  tokenPostfix: '.astro',
  ignoreCase: true,
  brackets: createComponentBrackets(),
  tokenizer: {
    // Initial state has no embed to pop; route non-frontmatter through markupReenter to establish HTML ownership once.
    root: [
      // Only file-start --- opens TypeScript frontmatter.
      [/---\s*$/, { token: 'keyword', switchTo: '@frontmatter', nextEmbedded: 'typescript' }],
      [/(?=.)/, { token: '@rematch', switchTo: '@markupReenter' }]
    ],
    // Pop only a standalone column-zero fence. Monaco’s ^ anchors the embed region, safe here because entry is at end-of-line; never reuse this for mid-line entry (#1127).
    frontmatter: [
      [/^---\s*$/, { token: 'keyword', switchTo: '@markupReenter', nextEmbedded: '@pop' }]
    ],
    // Markup always owns an HTML embed; return via markupReenter after each plain-JS expression.
    markup: [
      [
        /<script(?=\s|>)/,
        { token: 'tag', switchTo: '@scriptOpen.javascript', nextEmbedded: '@pop' }
      ],
      [/<style(?=\s|>)/, { token: 'tag', switchTo: '@styleOpen.css', nextEmbedded: '@pop' }],
      [/<!--/, { token: 'comment', switchTo: '@comment', nextEmbedded: '@pop' }],
      [/\{/, { token: 'delimiter.curly', switchTo: '@astroExpressionEnter', nextEmbedded: '@pop' }]
    ],
    // Zero-width transitions require @rematch or Monarch silently drops nextEmbedded and leaves markup without HTML.
    markupReenter: [
      [
        restOfLineWithinEmbedBudget,
        { token: '@rematch', switchTo: '@markup', nextEmbedded: 'html' }
      ],
      [/(?=.)/, { token: '@rematch', switchTo: '@markupPlain' }]
    ],
    // Keep over-budget structure without embeds to stop recursion; retry HTML on the next line when its remainder fits.
    markupPlain: [
      [/<script(?=\s|>)/, { token: 'tag', switchTo: '@scriptOpen.javascript' }],
      [/<style(?=\s|>)/, { token: 'tag', switchTo: '@styleOpen.css' }],
      [/<!--/, { token: 'comment', switchTo: '@comment' }],
      [/\{/, { token: 'delimiter.curly', switchTo: '@astroExpressionEnter' }],
      [
        restOfLineWithinEmbedBudget,
        { token: '@rematch', switchTo: '@markup', nextEmbedded: 'html' }
      ],
      [/<\/?[A-Za-z][^>]*>/, 'tag'],
      [/[^<{]+/, ''],
      [/./, '']
    ],
    comment: [
      [/-->/, { token: 'comment', switchTo: '@markupReenter' }],
      [/[^-]+/, 'comment'],
      [/./, 'comment']
    ],
    ...createComponentExpressionRules('astroExpression', /\}/, 'delimiter.curly', '@markupReenter'),
    ...createComponentBlockRules('@markupReenter')
  }
}

export const astroLanguageConfiguration = createComponentLanguageConfiguration()

export const registerAstroLanguage = createMonarchLanguageRegistration(
  { id: 'astro', extensions: ['.astro'], aliases: ['Astro'] },
  astroLanguageConfiguration,
  astroMonarchLanguage
)
