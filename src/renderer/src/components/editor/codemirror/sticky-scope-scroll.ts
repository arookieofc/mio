import { highlightingFor, syntaxTree } from '@codemirror/language'
import type { EditorState, Text } from '@codemirror/state'
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view'
import { highlightTree } from '@lezer/highlight'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import {
  isDocumentViewPairingCurrent,
  type DocumentViewPairing
} from './openidea-document-view-query'
import type { EditorOutlineSymbol } from './editor-outline-symbols'
import { editorOutline } from './openidea-editor-outline'
import { revealCodePosition } from './reveal-code-position'
import { stickyScopeHeaders, type StickyScopeHeader } from './sticky-scope-headers'

const MAX_SCOPE_ROWS = 4

function measureScopeRows(
  view: EditorView,
  symbols: readonly EditorOutlineSymbol[]
): StickyScopeHeader[] {
  const viewport = view.scrollDOM.getBoundingClientRect()
  const top = (viewport.top - view.documentTop) / view.scaleY
  const lineHeight = view.defaultLineHeight
  if (top <= 0 || lineHeight <= 0) {
    return []
  }
  const maxRows = Math.min(
    MAX_SCOPE_ROWS,
    Math.floor(view.scrollDOM.clientHeight / (4 * lineHeight))
  )
  let rows: StickyScopeHeader[] = []
  for (let count = 1; count <= maxRows; count++) {
    const below = top + count * lineHeight + 1
    if (below >= view.contentHeight) {
      break
    }
    const block = view.lineBlockAtHeight(below)
    const headers = stickyScopeHeaders(view.state, block.from, symbols).filter(
      (header) => view.lineBlockAt(header.position).bottom <= top
    )
    if (headers.length < count) {
      break
    }
    rows = headers.slice(0, count)
  }
  return rows
}

function renderScopeLine(code: HTMLElement, state: EditorState, { line, text }: StickyScopeHeader) {
  const start = state.doc.line(line).from
  let next = 0
  highlightTree(
    syntaxTree(state),
    { style: (tags) => highlightingFor(state, tags) },
    (from, to, styles) => {
      code.append(text.slice(next, from - start))
      const span = code.ownerDocument.createElement('span')
      span.className = styles
      span.textContent = text.slice(from - start, to - start)
      code.append(span)
      next = to - start
    },
    start,
    start + text.length
  )
  code.append(text.slice(next))
}

const stickyScopeTheme = EditorView.baseTheme({
  '.cm-mio-sticky-scopes': {
    position: 'sticky',
    top: '0',
    insetInlineStart: '0',
    width: '0',
    height: '0',
    flex: 'none',
    zIndex: 201
  },
  '.cm-mio-sticky-scope-list': {
    position: 'absolute',
    insetInlineStart: '0',
    backgroundColor: 'var(--background)',
    color: 'var(--foreground)',
    borderBottom: '1px solid var(--border)'
  },
  '.cm-mio-sticky-scope': {
    display: 'grid',
    gridTemplateColumns: 'var(--mio-scope-gutter) minmax(0, 1fr)',
    alignItems: 'center',
    border: 0,
    padding: 0,
    width: '100%',
    height: 'var(--mio-scope-line-height)',
    backgroundColor: 'transparent',
    color: 'inherit',
    font: 'inherit',
    textAlign: 'start',
    cursor: 'pointer'
  },
  '.cm-mio-sticky-scope:hover': { backgroundColor: 'var(--accent)' },
  '.cm-mio-sticky-scope:focus-visible': {
    outline: '1px solid var(--ring)',
    outlineOffset: '-1px'
  },
  '.cm-mio-sticky-scope-number': {
    color: 'var(--muted-foreground)',
    fontSize: '12px',
    textAlign: 'end',
    paddingInlineEnd: '8px',
    width: 'var(--mio-scope-number-width)',
    marginInlineStart: 'var(--mio-scope-number-offset)',
    fontVariantNumeric: 'tabular-nums'
  },
  '.cm-mio-sticky-scope-text': {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'pre',
    paddingInline: '4px 8px'
  }
})

class StickyScopeScroll {
  private readonly dom: HTMLDivElement
  private readonly list: HTMLDivElement
  private readonly unsubscribe: () => void
  private enabled = useAppStore.getState().settings?.editorStickyScroll !== false
  private renderedDoc: Text | null = null
  private renderedTree: ReturnType<typeof syntaxTree> | null = null
  private renderedDark = false
  private renderedRows: StickyScopeHeader[] = []
  private renderedNumbers = false
  private pairing: DocumentViewPairing | undefined
  private metrics = ''
  height = 0

  constructor(private readonly view: EditorView) {
    const document = view.dom.ownerDocument
    this.dom = document.createElement('div')
    this.dom.className = 'cm-mio-sticky-scopes'
    this.dom.hidden = true
    this.list = document.createElement('div')
    this.list.className = 'cm-mio-sticky-scope-list'
    this.list.setAttribute('role', 'group')
    this.list.setAttribute('aria-label', translate('ideStickyScroll.scopes', 'Enclosing scopes'))
    this.dom.append(this.list)
    view.scrollDOM.prepend(this.dom)
    view.scrollDOM.addEventListener('scroll', this.schedule, { passive: true })
    this.unsubscribe = useAppStore.subscribe((state) => {
      const enabled = state.settings?.editorStickyScroll !== false
      if (enabled !== this.enabled) {
        this.enabled = enabled
        this.schedule()
      }
    })
    this.schedule()
  }

  update(update: ViewUpdate) {
    if (
      update.docChanged ||
      update.viewportChanged ||
      update.geometryChanged ||
      update.startState.facet(EditorView.darkTheme) !== update.state.facet(EditorView.darkTheme) ||
      syntaxTree(update.startState) !== syntaxTree(update.state) ||
      update.startState.field(editorOutline, false) !== update.state.field(editorOutline, false)
    ) {
      this.schedule()
    }
  }

  private schedule = () => {
    this.view.requestMeasure({
      key: this,
      read: (view) => {
        const outline = view.state.field(editorOutline, false)
        const currentOutline = isDocumentViewPairingCurrent(outline?.pairing) ? outline : null
        const rows =
          this.enabled && view.inView ? measureScopeRows(view, currentOutline?.roots ?? []) : []
        const gutters = rows.length
          ? view.scrollDOM.querySelector<HTMLElement>('.cm-gutters-before')
          : null
        const numbers = gutters?.querySelector<HTMLElement>('.cm-lineNumbers')
        return {
          rows,
          pairing: currentOutline?.pairing,
          width: view.scrollDOM.clientWidth,
          lineHeight: view.defaultLineHeight,
          gutter: gutters?.offsetWidth ?? 0,
          numberWidth: numbers?.offsetWidth ?? 0,
          numberOffset: numbers?.offsetLeft ?? 0
        }
      },
      write: ({ rows, pairing, width, lineHeight, gutter, numberWidth, numberOffset }) => {
        if (!this.dom.isConnected) {
          return
        }
        this.pairing = pairing
        this.dom.hidden = !rows.length
        this.height = rows.length ? rows.length * lineHeight + 1 : 0
        const tabSize = this.view.state.tabSize
        const metrics = `${width}:${lineHeight}:${gutter}:${numberWidth}:${numberOffset}:${tabSize}`
        if (rows.length && metrics !== this.metrics) {
          this.metrics = metrics
          this.list.style.width = `${width}px`
          this.list.style.setProperty('--mio-scope-line-height', `${lineHeight}px`)
          this.list.style.setProperty('--mio-scope-gutter', `${gutter}px`)
          this.list.style.setProperty('--mio-scope-number-width', `${numberWidth}px`)
          this.list.style.setProperty('--mio-scope-number-offset', `${numberOffset}px`)
          this.list.style.tabSize = String(tabSize)
        }
        this.renderRows(rows, numberWidth > 0)
      }
    })
  }

  private renderRows(rows: StickyScopeHeader[], numbers: boolean) {
    const { state } = this.view
    const doc = state.doc
    const tree = syntaxTree(state)
    const dark = state.facet(EditorView.darkTheme)
    if (
      this.renderedDoc === doc &&
      this.renderedTree === tree &&
      this.renderedDark === dark &&
      this.renderedNumbers === numbers &&
      this.renderedRows.length === rows.length &&
      this.renderedRows.every((row, index) => row.position === rows[index].position)
    ) {
      return
    }
    this.renderedDoc = doc
    this.renderedTree = tree
    this.renderedDark = dark
    this.renderedRows = rows
    this.renderedNumbers = numbers
    const document = this.view.dom.ownerDocument
    this.list.replaceChildren(
      ...rows.map((header) => {
        const { line, position, text } = header
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'cm-mio-sticky-scope'
        button.setAttribute(
          'aria-label',
          translate('ideStickyScroll.jump', 'Go to line {{line}}, {{code}}', {
            line,
            code: text.trim()
          })
        )
        const number = document.createElement('span')
        number.className = 'cm-mio-sticky-scope-number'
        number.textContent = numbers ? String(line) : ''
        const code = document.createElement('span')
        code.className = 'cm-mio-sticky-scope-text'
        renderScopeLine(code, state, header)
        button.append(number, code)
        button.addEventListener('click', () => {
          if (
            this.enabled &&
            this.view.inView &&
            this.view.state.doc === doc &&
            isDocumentViewPairingCurrent(this.pairing)
          ) {
            revealCodePosition(this.view, position)
          }
        })
        return button
      })
    )
  }

  destroy() {
    this.unsubscribe()
    this.view.scrollDOM.removeEventListener('scroll', this.schedule)
    this.dom.remove()
  }
}

const stickyScopePlugin = ViewPlugin.fromClass(StickyScopeScroll, {
  provide: (plugin) =>
    EditorView.scrollMargins.of((view) => ({ top: view.plugin(plugin)?.height ?? 0 }))
})

export const stickyScopeScroll = [stickyScopePlugin, stickyScopeTheme]
