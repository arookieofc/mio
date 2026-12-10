import type * as Monaco from 'monaco-editor'
import { restOfLineWithinEmbedBudget } from './monarch-embed-entry-budget'
import {
  createComponentBlockRules,
  createComponentBrackets,
  createComponentExpressionRules,
  createComponentLanguageConfiguration
} from './component-markup-rules'
import { createMonarchLanguageRegistration } from './monarch-language-registration'

export const svelteMonarchLanguage: Monaco.languages.IMonarchLanguage = {
  defaultToken: '',
  tokenPostfix: '.svelte',
  ignoreCase: true,
  brackets: createComponentBrackets(),
  tokenizer: {
    // File-start state has no embed to pop; enter HTML before markup and always return through markupReenter.
    root: [
      [/<script(?=\s|>)/, { token: 'tag', switchTo: '@scriptOpen.typescript' }],
      [/<style(?=\s|>)/, { token: 'tag', switchTo: '@styleOpen.css' }],
      [/<!--/, { token: 'comment', switchTo: '@comment' }],
      [/\{\s*\/(if|each|await|key|snippet)\s*\}/, 'keyword.control'],
      [
        /\{\s*#(if|each|await|key|snippet)\b/,
        { token: 'keyword.control', switchTo: '@svelteBlockExpressionEnter' }
      ],
      [
        /\{\s*:(else|then|catch)\b/,
        { token: 'keyword.control', switchTo: '@svelteBlockExpressionEnter' }
      ],
      [
        /\{\s*@(html|debug|const|render)\b/,
        { token: 'keyword.control', switchTo: '@svelteExpressionEnter' }
      ],
      [/\{(?=[^#:/@])/, { token: 'delimiter.curly', switchTo: '@svelteExpressionEnter' }],
      // Use @rematch for zero-width transitions or Monarch drops nextEmbedded, leaving markup without the HTML its pop rules require.
      [
        restOfLineWithinEmbedBudget,
        { token: '@rematch', switchTo: '@markup', nextEmbedded: 'html' }
      ],
      // Over-budget structure omits embeds so the rest of the line cannot deepen recursion.
      [/<\/?[A-Za-z][^>]*>/, 'tag'],
      [/[^<{]+/, ''],
      [/./, '']
    ],
    // Markup always owns HTML; parent pop rules handle exits before rematching. Use switchTo for flat state transitions or repeated reentry reaches Monarch maxStack.
    markup: [
      [
        /<script(?=\s|>)/,
        { token: 'tag', switchTo: '@scriptOpen.typescript', nextEmbedded: '@pop' }
      ],
      [/<style(?=\s|>)/, { token: 'tag', switchTo: '@styleOpen.css', nextEmbedded: '@pop' }],
      [/<!--/, { token: 'comment', switchTo: '@comment', nextEmbedded: '@pop' }],
      // Only pop rules can interrupt the active HTML embed for a Svelte closer.
      [
        /\{\s*\/(if|each|await|key|snippet)\s*\}/,
        { token: 'keyword.control', switchTo: '@markupReenter', nextEmbedded: '@pop' }
      ],
      [
        /\{\s*#(if|each|await|key|snippet)\b/,
        { token: 'keyword.control', switchTo: '@svelteBlockExpressionEnter', nextEmbedded: '@pop' }
      ],
      [
        /\{\s*:(else|then|catch)\b/,
        { token: 'keyword.control', switchTo: '@svelteBlockExpressionEnter', nextEmbedded: '@pop' }
      ],
      [
        /\{\s*@(html|debug|const|render)\b/,
        { token: 'keyword.control', switchTo: '@svelteExpressionEnter', nextEmbedded: '@pop' }
      ],
      [
        /\{(?=[^#:/@])/,
        { token: 'delimiter.curly', switchTo: '@svelteExpressionEnter', nextEmbedded: '@pop' }
      ]
    ],
    // Reentry pushes HTML through zero-width @rematch; any other token would fail Monarch’s progress check.
    markupReenter: [
      [
        restOfLineWithinEmbedBudget,
        { token: '@rematch', switchTo: '@markup', nextEmbedded: 'html' }
      ],
      // Over budget: `root` carries the same structural rules without embeds.
      [/(?=.)/, { token: '@rematch', switchTo: '@root' }]
    ],
    comment: [
      [/-->/, { token: 'comment', switchTo: '@markupReenter' }],
      [/[^-]+/, 'comment'],
      [/./, 'comment']
    ],
    ...createComponentExpressionRules(
      'svelteExpression',
      /\}/,
      'delimiter.curly',
      '@markupReenter'
    ),
    ...createComponentExpressionRules(
      'svelteBlockExpression',
      /\}/,
      'keyword.control',
      '@markupReenter'
    ),
    ...createComponentBlockRules('@markupReenter')
  }
}

export const svelteLanguageConfiguration = createComponentLanguageConfiguration()

export const registerSvelteLanguage = createMonarchLanguageRegistration(
  { id: 'svelte', extensions: ['.svelte'], aliases: ['Svelte'] },
  svelteLanguageConfiguration,
  svelteMonarchLanguage
)
