import type * as Monaco from 'monaco-editor'
import {
  restOfLineWithinEmbedBudget,
  tagCloseWithinEmbedBudget
} from './monarch-embed-entry-budget'
import {
  createComponentBlockRules,
  createComponentBrackets,
  createComponentExpressionRules,
  createComponentLanguageConfiguration
} from './component-markup-rules'
import { createMonarchLanguageRegistration } from './monarch-language-registration'

export const vueMonarchLanguage: Monaco.languages.IMonarchLanguage = {
  defaultToken: '',
  tokenPostfix: '.vue',
  ignoreCase: true,
  brackets: createComponentBrackets(),
  tokenizer: {
    root: [
      [/<template(?=\s|>)/, 'tag', '@templateOpen'],
      [/<script(?=\s|>)/, 'tag', '@scriptOpen.typescript'],
      [/<style(?=\s|>)/, 'tag', '@styleOpen.css'],
      [/<!--/, 'comment', '@comment'],
      [/<\/?[A-Za-z][^>]*>/, 'tag'],
      [/[^<]+/, '']
    ],
    comment: [
      [/-->/, 'comment', '@pop'],
      [/[^-]+/, 'comment'],
      [/./, 'comment']
    ],
    templateOpen: [
      [/\/>/, 'tag', '@pop'],
      [
        tagCloseWithinEmbedBudget,
        { token: 'tag', switchTo: '@templateBody', nextEmbedded: 'html' }
      ],
      [/>/, { token: 'tag', switchTo: '@templateBodyPlain' }],
      { include: '@tagAttributes' }
    ],
    // Template body always owns HTML; re-enter via templateBodyReenter and keep switchTo transitions flat so </template> returns to root.
    templateBody: [
      [
        /\{\{/,
        { token: 'delimiter.curly', switchTo: '@templateExpressionEnter', nextEmbedded: '@pop' }
      ],
      [/<\/template\s*>/, { token: 'tag', next: '@pop', nextEmbedded: '@pop' }]
    ],
    // Zero-width reentry requires @rematch or Monarch drops the pending HTML embed needed by template-body pop rules.
    templateBodyReenter: [
      [
        restOfLineWithinEmbedBudget,
        { token: '@rematch', switchTo: '@templateBody', nextEmbedded: 'html' }
      ],
      [/(?=.)/, { token: '@rematch', switchTo: '@templateBodyPlain' }]
    ],
    // Over-budget bodies keep structure without touching embeds, bounding recursion for the rest of the line.
    templateBodyPlain: [
      [/\{\{/, { token: 'delimiter.curly', switchTo: '@templateExpressionEnter' }],
      [/<\/template\s*>/, { token: 'tag', next: '@pop' }],
      [
        restOfLineWithinEmbedBudget,
        { token: '@rematch', switchTo: '@templateBody', nextEmbedded: 'html' }
      ],
      [/<\/?[A-Za-z][^>]*>/, 'tag'],
      [/[^<{]+/, ''],
      [/./, '']
    ],
    ...createComponentExpressionRules(
      'templateExpression',
      /\}\}/,
      'delimiter.curly',
      '@templateBodyReenter'
    ),
    ...createComponentBlockRules('@pop')
  }
}

export const vueLanguageConfiguration = createComponentLanguageConfiguration()

export const registerVueLanguage = createMonarchLanguageRegistration(
  { id: 'vue', extensions: ['.vue'], aliases: ['Vue'] },
  vueLanguageConfiguration,
  vueMonarchLanguage
)
