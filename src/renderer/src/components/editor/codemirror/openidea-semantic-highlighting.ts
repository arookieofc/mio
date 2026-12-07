import { highlightingFor } from '@codemirror/language'
import { Prec, StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet } from '@codemirror/view'
import { tags, type Tag } from '@lezer/highlight'
import { useAppStore } from '@/store'
import { onRuntimeEnvironmentRevisionsPublished } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { createCoalescingKeyedRunner } from '../../../../../shared/concurrency/coalescing-keyed-runner'
import type { OpenIdeaSemanticTokens } from '../../../../../shared/rpc-contract/editor/openidea-document'
import {
  isDocumentViewPairingCurrent,
  queryOpenIdeaDocumentView,
  type DocumentViewPairing
} from './openidea-document-view-query'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { semanticTokenRanges, type SemanticTokenRole } from './semantic-token-ranges'

const roleTags: Record<SemanticTokenRole, Tag> = {
  type: tags.typeName,
  namespace: tags.namespace,
  function: tags.function(tags.variableName),
  property: tags.propertyName,
  annotation: tags.attributeName,
  parameter: tags.variableName,
  variable: tags.variableName,
  keyword: tags.keyword,
  string: tags.string,
  comment: tags.comment,
  number: tags.number,
  regexp: tags.regexp,
  operator: tags.operator
}

const setTokens = StateEffect.define<OpenIdeaSemanticTokens | null>()
const tokenField = StateField.define<OpenIdeaSemanticTokens | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setTokens)) {
        return effect.value
      }
    }
    return tr.docChanged ? null : value
  }
})

function decorate(view: EditorView): DecorationSet {
  const { state, visibleRanges } = view
  const tokens = state.field(tokenField)
  if (!tokens) {
    return Decoration.none
  }
  const marks = new Map<string, Decoration>()
  return Decoration.set(
    semanticTokenRanges(state.doc, tokens, visibleRanges).map((token) => {
      const syntax = highlightingFor(state, [roleTags[token.role]])
      const className = [
        `cm-mio-semantic-${token.role}`,
        syntax,
        token.deprecated && 'cm-mio-semantic-deprecated',
        token.staticMember && 'cm-mio-semantic-static'
      ]
        .filter(Boolean)
        .join(' ')
      let mark = marks.get(className)
      if (!mark) {
        mark = Decoration.mark({ class: className })
        marks.set(className, mark)
      }
      return mark.range(token.from, token.to)
    }),
    true
  )
}

const REFRESH_DELAY = 400
const INITIAL_RETRY_DELAYS = [1000, 3000]

export function openIdeaSemanticHighlighting(document: OpenIdeaEditorDocument) {
  return [
    tokenField,
    // Ensure parser marks surround semantic marks where they cover the same text.
    Prec.highest(
      ViewPlugin.define(
        (view) => {
          const run = createCoalescingKeyedRunner<void>()
          let generation = 0
          let disposed = false
          let timer: ReturnType<typeof setTimeout> | undefined
          let enabled = useAppStore.getState().settings?.editorSemanticHighlighting !== false
          let wasInView = view.inView
          let pairing: DocumentViewPairing | undefined

          function queue(ticket: number, delay: number, attempt = 0) {
            timer = setTimeout(() => {
              timer = undefined
              void run('view', 'semanticTokens', () => refresh(ticket, attempt)).catch(() => {})
            }, delay)
          }

          function current(ticket: number) {
            return !disposed && enabled && ticket === generation && view.inView
          }

          async function refresh(ticket: number, attempt: number) {
            const doc = view.state.doc
            const alive = () => current(ticket) && view.state.doc === doc
            const result = await queryOpenIdeaDocumentView(
              document,
              doc,
              { kind: 'semanticTokens' },
              alive
            )
            if (!result || !alive() || !isDocumentViewPairingCurrent(result.pairing)) {
              return
            }
            const { reply } = result
            if (reply?.kind === 'semanticTokens') {
              pairing = result.pairing
              view.dispatch({ effects: setTokens.of(reply.tokens) })
              const retryDelay = INITIAL_RETRY_DELAYS[attempt]
              if (retryDelay !== undefined && !reply.tokens?.data?.length) {
                queue(ticket, retryDelay, attempt + 1)
              }
            }
          }

          function schedule(delay = REFRESH_DELAY) {
            const ticket = ++generation
            clearTimeout(timer)
            if (enabled && view.state.doc.length > 0) {
              queue(ticket, delay)
            }
          }

          const unsubscribe = useAppStore.subscribe((state, previous) => {
            if (
              state.settings?.editorSemanticHighlighting !==
              previous.settings?.editorSemanticHighlighting
            ) {
              enabled = state.settings?.editorSemanticHighlighting !== false
              if (!enabled) {
                queueMicrotask(() => {
                  if (!disposed && !enabled) {
                    view.dispatch({ effects: setTokens.of(null) })
                  }
                })
              }
              schedule(0)
            }
          })
          const stopWatchingPairing = onRuntimeEnvironmentRevisionsPublished(() => {
            if (!isDocumentViewPairingCurrent(pairing)) {
              pairing = undefined
              schedule(0)
              queueMicrotask(() => {
                if (!disposed) {
                  view.dispatch({ effects: setTokens.of(null) })
                }
              })
            }
          })
          schedule()
          return {
            decorations: decorate(view),
            update(update) {
              if (
                update.docChanged ||
                (update.focusChanged && view.hasFocus) ||
                (view.inView && !wasInView)
              ) {
                schedule()
              }
              wasInView = view.inView
              if (
                update.docChanged ||
                update.viewportChanged ||
                update.startState.facet(EditorView.darkTheme) !==
                  update.state.facet(EditorView.darkTheme) ||
                update.startState.field(tokenField) !== update.state.field(tokenField)
              ) {
                this.decorations = decorate(view)
              }
            },
            destroy() {
              disposed = true
              clearTimeout(timer)
              unsubscribe()
              stopWatchingPairing()
            }
          }
        },
        { decorations: (plugin) => plugin.decorations }
      )
    ),
    EditorView.baseTheme({
      '.cm-mio-semantic-deprecated': { textDecorationLine: 'line-through' },
      '.cm-mio-semantic-static': { fontStyle: 'italic' }
    })
  ]
}
