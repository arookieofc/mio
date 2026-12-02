import { create } from 'zustand'
import { invokeNative, isTauriNativeHost, listenNative } from '@/web/tauri-native-host'
import { openEditorSource } from '@/lib/editor/file-operations/editor-source-location'
import { navigateToSourceLocation } from '../debug/debug-session-paths'
import { executeCodeRenameCommit, type CodeIntelligenceState } from './code-intelligence-actions'
import {
  runBeginRenameFlow,
  runCodeGotoFlow,
  runFindReferencesFlow,
  runOpenOutlineFlow
} from './code-intelligence-operations'
import type {
  SourcePosition,
  LspDiagnosticsEvent,
  LspRuntimeStatusEvent,
  LspServerStatus
} from './code-intelligence-types'
import { CodeNavigationHistory } from './code-navigation-history'

function navigateToPosition(loc: SourcePosition): void {
  if (loc.workspace) {
    openEditorSource(loc.filePath, loc.line, loc.column ?? 1, loc.workspace)
  } else {
    navigateToSourceLocation(loc.filePath, loc.line, loc.column ?? 1)
  }
}

const navHistory = new CodeNavigationHistory()
const liveBufferReaders = new Map<string, () => string>()
let listenersInstalled = false
let hintTimer: ReturnType<typeof setTimeout> | null = null

export type {
  CodeChooserState,
  CodeContextMenuRequest,
  CodeOutlineState,
  CodeRenameRequest,
  CodeStatusHint
} from './code-intelligence-actions'

export function registerLiveCodeBufferReader(fileId: string, reader: () => string): () => void {
  liveBufferReaders.set(fileId, reader)
  return () => {
    if (liveBufferReaders.get(fileId) === reader) {
      liveBufferReaders.delete(fileId)
    }
  }
}

export const useCodeIntelligenceStore = create<CodeIntelligenceState>((set, get) => {
  const callbacks = {
    history: navHistory,
    jumpToLocation: (target: SourcePosition, origin?: SourcePosition & { column: number }) =>
      get().jumpToLocation(target, origin),
    showStatusHint: (hint: NonNullable<CodeIntelligenceState['statusHint']>) =>
      get().showStatusHint(hint),
    setChooser: (chooser: CodeIntelligenceState['chooser']) => set({ chooser }),
    setOutline: (outline: CodeIntelligenceState['outline']) => set({ outline }),
    setRenameRequest: (renameRequest: CodeIntelligenceState['renameRequest']) =>
      set({ renameRequest })
  }

  return {
    diagnosticsByFile: {},
    runtimeStatusByServer: {},
    serverStatuses: [],
    installingServerId: null,
    canGoBack: false,
    canGoForward: false,
    chooser: null,
    outline: null,
    renameRequest: null,
    callHierarchyRequest: null,
    quickFixRequest: null,
    contextMenu: null,
    statusHint: null,

    recordCursorPlace: (filePath, line, column, workspace) => {
      navHistory.update({ filePath, line, column, workspace }, false)
      set({ canGoBack: navHistory.canGoBack(), canGoForward: navHistory.canGoForward() })
    },

    jumpToLocation: (target, origin) => {
      if (origin) {
        navHistory.recordJump(origin, {
          workspace: target.workspace,
          filePath: target.filePath,
          line: target.line,
          column: target.column ?? 1
        })
      } else {
        navHistory.update(
          {
            filePath: target.filePath,
            line: target.line,
            column: target.column ?? 1,
            workspace: target.workspace
          },
          true
        )
      }
      set({
        canGoBack: navHistory.canGoBack(),
        canGoForward: navHistory.canGoForward(),
        chooser: null,
        outline: null
      })
      navigateToPosition(target)
    },

    navigateBack: () => {
      const loc = navHistory.back()
      if (!loc) {
        return false
      }
      set({ canGoBack: navHistory.canGoBack(), canGoForward: navHistory.canGoForward() })
      navigateToPosition(loc)
      return true
    },

    navigateForward: () => {
      const loc = navHistory.forward()
      if (!loc) {
        return false
      }
      set({ canGoBack: navHistory.canGoBack(), canGoForward: navHistory.canGoForward() })
      navigateToPosition(loc)
      return true
    },

    closeChooser: () => set({ chooser: null }),
    closeOutline: () => set({ outline: null }),
    closeRename: () => set({ renameRequest: null }),
    openContextMenu: (req) => set({ contextMenu: req }),
    closeContextMenu: () => set({ contextMenu: null }),

    showStatusHint: (hint) => {
      if (hintTimer) {
        clearTimeout(hintTimer)
      }
      set({ statusHint: hint })
      hintTimer = setTimeout(() => {
        set({ statusHint: null })
        hintTimer = null
      }, 3200)
    },

    dismissStatusHint: () => {
      if (hintTimer) {
        clearTimeout(hintTimer)
        hintTimer = null
      }
      set({ statusHint: null })
    },

    runGoto: (params) => runCodeGotoFlow(params, callbacks),
    runFindReferences: (params) => runFindReferencesFlow(params, callbacks),
    openOutline: (params) => runOpenOutlineFlow(params, callbacks),
    beginRename: (params) => runBeginRenameFlow(params, callbacks),

    commitRename: async (newName) => {
      const req = get().renameRequest
      if (!req) {
        return
      }
      const trimmed = newName.trim()
      set({ renameRequest: null })
      if (!trimmed || trimmed === req.currentName) {
        return
      }
      try {
        const message = await executeCodeRenameCommit(
          req,
          trimmed,
          (id) => liveBufferReaders.get(id)?.() ?? null
        )
        if (message) {
          get().showStatusHint({ text: message, tone: 'info' })
        }
      } catch (error) {
        get().showStatusHint({
          text: error instanceof Error ? error.message : String(error),
          tone: 'warning'
        })
      }
    },

    refreshServerStatuses: async (workspaceRoot) => {
      if (!isTauriNativeHost()) {
        return
      }
      try {
        const serverStatuses = await invokeNative<LspServerStatus[]>('poc_lsp_server_statuses', {
          workspaceRoot: workspaceRoot ?? null
        })
        set({ serverStatuses })
      } catch {
        // Non-fatal in UI status probe.
      }
    },

    installServer: async (serverId, workspaceRoot) => {
      if (!isTauriNativeHost()) {
        return
      }
      set({ installingServerId: serverId })
      try {
        await invokeNative<LspServerStatus>('poc_lsp_install_server', {
          serverId,
          workspaceRoot: workspaceRoot ?? null
        })
        await get().refreshServerStatuses(workspaceRoot)
        get().showStatusHint({ text: `Installed ${serverId}`, tone: 'info' })
      } catch (err) {
        get().showStatusHint({
          text: err instanceof Error ? err.message : String(err),
          tone: 'warning'
        })
      } finally {
        set({ installingServerId: null })
      }
    }
  }
})

export function installCodeLspEventListeners(): void {
  if (listenersInstalled || !isTauriNativeHost()) {
    return
  }
  listenersInstalled = true
  listenNative<LspDiagnosticsEvent>('lsp:diagnostics', (payload) => {
    useCodeIntelligenceStore.setState((state) => ({
      diagnosticsByFile: {
        ...state.diagnosticsByFile,
        [payload.fileKey]: payload.diagnostics
      }
    }))
  })
  listenNative<LspRuntimeStatusEvent>('lsp:status', (payload) => {
    useCodeIntelligenceStore.setState((state) => ({
      runtimeStatusByServer: {
        ...state.runtimeStatusByServer,
        [payload.serverId]: payload
      }
    }))
  })
}
