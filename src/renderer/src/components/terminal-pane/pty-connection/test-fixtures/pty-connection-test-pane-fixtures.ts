import { vi } from 'vitest'
import type { Mock } from 'vitest'
import type { ITerminalOptions } from '@xterm/xterm'
import type { PtyReplayDataMeta } from '../../pty-transport/pty-transport-types'

export const LEAF_1 = '11111111-1111-4111-8111-111111111111' as const
export const LEAF_2 = '22222222-2222-4222-8222-222222222222' as const

export function leafIdForPane(paneId: number): string {
  return paneId === 2 ? LEAF_2 : LEAF_1
}

export type ConnectCallbacks = {
  onReattachDetermined?: () => void
  onConnect?: () => void
  onStreamRecovered?: () => void
  onData?: (
    data: string,
    meta?: { seq?: number; rawLength?: number; background?: boolean; droppedOutput?: boolean }
  ) => void
  onReplayData?: (data: string, meta?: PtyReplayDataMeta) => void
  onError?: (msg: string) => void
  onErrorCleared?: (msg: string) => void
  onWriteUnavailable?: () => void
  onOutputPauseChanged?: (paused: boolean, supported: boolean, dropsReported?: boolean) => void
  onPausedOutputDropped?: () => void
}

export function createPaneContainer(): HTMLElement {
  const container = new EventTarget() as HTMLElement
  Object.defineProperty(container, 'dataset', {
    configurable: true,
    value: {}
  })
  return container
}

export type MockPaneDisposable = { dispose: Mock }

export type MockPaneBuffer = {
  type: 'normal' | 'alternate'
  viewportY: number
  baseY: number
  cursorY: number
  cursorX: number
  getLine: (row: number) => { translateToString: (trimRight?: boolean) => string } | undefined
}

export type MockPaneTerminal = {
  cols: number
  rows: number
  element: object
  buffer: { active: MockPaneBuffer }
  modes: { bracketedPasteMode: boolean; sendFocusMode: boolean }
  options: {
    windowsPty?: ITerminalOptions['windowsPty']
    scrollback: number
    ignoreBracketedPasteMode: boolean
    theme: { foreground: string; background: string }
    vtExtensions: { kittyKeyboard: boolean }
  }
  write: Mock<(data: string | Uint8Array, callback?: () => void) => void>
  resize: Mock<(cols: number, rows: number) => void>
  clear: Mock
  scrollToBottom: Mock<() => void>
  scrollToLine: Mock<(line: number) => void>
  scrollLines: Mock<(amount: number) => void>
  paste: Mock<(data: string) => void>
  onData: Mock
  onResize: Mock
  onRender: Mock
  onTitleChange: Mock
  hasSelection: Mock<() => boolean>
  parser: {
    registerCsiHandler: Mock
    registerOscHandler: Mock
  }
}

export type MockPane = {
  id: number
  leafId: string
  stablePaneId: string
  terminal: MockPaneTerminal
  container: HTMLElement
  fitAddon: {
    fit: Mock<() => void>
    proposeDimensions: Mock<() => { cols: number; rows: number }>
  }
}

const testPanes: MockPane[] = []

export function createPane(paneId: number): MockPane {
  const leafId = leafIdForPane(paneId)
  const activeBuffer = {
    // Keep buffer type mutable to test replay switches when snapshot and live xterm disagree.
    type: 'normal' as 'normal' | 'alternate',
    viewportY: 0,
    baseY: 0,
    cursorY: 0,
    cursorX: 0,
    getLine: (_row: number): { translateToString: (trimRight?: boolean) => string } | undefined =>
      undefined
  }
  const terminal = {
    cols: 120,
    rows: 40,
    element: {},
    buffer: {
      active: activeBuffer
    },
    modes: {
      bracketedPasteMode: false,
      sendFocusMode: false
    },
    options: {
      scrollback: 5_000,
      ignoreBracketedPasteMode: false,
      theme: {
        foreground: '#eeeeee',
        background: '#111111'
      },
      vtExtensions: { kittyKeyboard: true }
    },
    write: vi.fn<(data: string | Uint8Array, callback?: () => void) => void>(function write(
      ...args
    ): void {
      const [data, callback] = args
      if (data.length === 0 || callback?.name === 'runParsedSteps') {
        callback?.()
      }
    }),
    resize: vi.fn(),
    clear: vi.fn(),
    scrollToBottom: vi.fn(() => {
      activeBuffer.viewportY = activeBuffer.baseY
    }),
    scrollToLine: vi.fn((line: number) => {
      activeBuffer.viewportY = line
    }),
    scrollLines: vi.fn((amount: number) => {
      activeBuffer.viewportY = Math.max(
        0,
        Math.min(activeBuffer.baseY, activeBuffer.viewportY + amount)
      )
    }),
    paste: vi.fn(),
    onData: vi.fn(() => ({ dispose: vi.fn() })),
    onResize: vi.fn(() => ({ dispose: vi.fn() })),
    onRender: vi.fn((_listener: () => void) => ({ dispose: vi.fn() })),
    onTitleChange: vi.fn(() => ({ dispose: vi.fn() })),
    hasSelection: vi.fn(() => false),
    parser: {
      registerCsiHandler: vi.fn(() => ({ dispose: vi.fn() })),
      registerOscHandler: vi.fn(() => ({ dispose: vi.fn() }))
    }
  }
  const pane: MockPane = {
    id: paneId,
    leafId,
    stablePaneId: leafId,
    terminal,
    container: createPaneContainer(),
    fitAddon: {
      fit: vi.fn(),
      proposeDimensions: vi.fn(() => ({ cols: terminal.cols, rows: terminal.rows }))
    }
  }
  testPanes.push(pane)
  return pane
}

export type MockPaneSummary = { id: number; leafId: string }

export type MockPaneManager = {
  setPaneGpuRendering: Mock
  markPaneHasComplexScriptOutput: Mock
  hasWebglRenderer: Mock<() => boolean>
  getPanes: Mock<() => MockPaneSummary[]>
  closePane: Mock
  getActivePane: Mock<() => { id: number; leafId?: string } | null>
  getNumericIdForLeaf: Mock<(leafId: string) => number | null>
  getLeafId: Mock<(paneId: number) => string | null>
  setActivePane: Mock<(paneId: number) => void>
}

export function createManager(
  paneCount = 1,
  initialActivePaneId: number | null = null
): MockPaneManager {
  let activePaneId = initialActivePaneId
  const panes = Array.from({ length: paneCount }, (_, index) => ({
    id: index + 1,
    leafId: leafIdForPane(index + 1)
  }))
  return {
    setPaneGpuRendering: vi.fn(),
    markPaneHasComplexScriptOutput: vi.fn(),
    hasWebglRenderer: vi.fn(() => false),
    getPanes: vi.fn(() => panes),
    closePane: vi.fn(),
    getActivePane: vi.fn<() => { id: number; leafId?: string } | null>(() =>
      activePaneId === null
        ? null
        : (panes.find((candidate) => candidate.id === activePaneId) ?? null)
    ),
    getNumericIdForLeaf: vi.fn((leafId: string) => {
      return panes.find((candidate) => candidate.leafId === leafId)?.id ?? null
    }),
    getLeafId: vi.fn((paneId: number) => {
      return panes.find((candidate) => candidate.id === paneId)?.leafId ?? null
    }),
    setActivePane: vi.fn((paneId: number) => {
      activePaneId = paneId
    })
  }
}
