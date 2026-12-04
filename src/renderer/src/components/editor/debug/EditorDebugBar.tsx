import type { OpenIdeaEditorContext } from '@/lib/editor/file-operations/editor-language-host'
import { resolveEditorHost } from '@/lib/editor/file-operations/editor-language-host'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { openWorkspaceEditorDialog } from '../workspace-editor-actions'
import { MANUAL_LAUNCH_PRESET, useDebugLaunchPresets } from './use-debug-launch-presets'
import { useImperativeHandle, useState, type Ref } from 'react'
import { Bug, CircleDot, Ellipsis, ListChecks, Pause, Play, Plug, Square } from 'lucide-react'
import { Button } from '../../ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '../../ui/dropdown-menu'
import { EditorDebugLaunchSlot } from './EditorDebugLaunchSlot'
import { DebugMissingAdapterBanner } from './DebugAdaptersSection'
import { DebugAttachProcessDialog } from './DebugAttachProcessDialog'
import { DebugBreakpointsDialog } from './DebugBreakpointsDialog'
import { DebugLaunchConfigPopover } from './DebugLaunchConfigPopover'
import { useTranslate } from '@/i18n/use-translate'
import {
  inferAdapterForFile,
  useDebugSessionStore,
  type DebugAdapterId
} from '@/store/debug/use-debug-session-store'
import type { DebugStepInTarget } from '@/store/debug/debug-session-types'

const ADAPTER_IDS: readonly DebugAdapterId[] = [
  'debugpy',
  'js-debug',
  'codelldb',
  'delve',
  'lldb-dap',
  'netcoredbg',
  'rdbg'
]

export function EditorDebugBar({
  context,
  relativePath,
  launchRef
}: {
  context: OpenIdeaEditorContext
  relativePath: string
  launchRef: Ref<() => void>
}): React.JSX.Element {
  const { filePath, worktreeId, workspaceRoot } = context
  const [manualAdapter, setManualAdapter] = useState<DebugAdapterId | null>(null)
  const [requestMode, setRequestMode] = useState<'launch' | 'attach'>('launch')
  const [argsText, setArgsText] = useState('')
  const [cwdOverride, setCwdOverride] = useState('')
  const [extraJson, setExtraJson] = useState('')
  const [attachOpen, setAttachOpen] = useState(false)
  const [breakpointsOpen, setBreakpointsOpen] = useState(false)
  const t = useTranslate()
  // Static keys so extraction sees every adapter label; the tool names stay English.
  const adapterLabels: Record<DebugAdapterId, string> = {
    debugpy: t('auto.components.editor.debug.adapterPython', 'Python (debugpy)'),
    'js-debug': t('auto.components.editor.debug.adapterNode', 'Node / TS (js-debug)'),
    codelldb: t('auto.components.editor.debug.adapterRust', 'Rust / C++ (codelldb)'),
    delve: t('auto.components.editor.debug.adapterGo', 'Go (delve)'),
    'lldb-dap': t('auto.components.editor.debug.adapterLldb', 'LLDB (lldb-dap)'),
    netcoredbg: t('auto.components.editor.debug.adapterDotnet', '.NET (netcoredbg)'),
    rdbg: t('auto.components.editor.debug.adapterRuby', 'Ruby (rdbg)')
  }

  const status = useDebugSessionStore((s) => s.status)
  const smartStep = useDebugSessionStore((s) => s.smartStep)
  const breakpointsMuted = useDebugSessionStore((s) => s.breakpointsMuted)
  const lastError = useDebugSessionStore((s) => s.lastError)

  const setBreakpointsMuted = useDebugSessionStore((s) => s.setBreakpointsMuted)
  const startSession = useDebugSessionStore((s) => s.startSession)
  const stopSession = useDebugSessionStore((s) => s.stopSession)
  const resume = useDebugSessionStore((s) => s.resume)
  const pause = useDebugSessionStore((s) => s.pause)
  const chooseSmartStepTarget = useDebugSessionStore((s) => s.chooseSmartStepTarget)
  const cancelSmartStep = useDebugSessionStore((s) => s.cancelSmartStep)
  const target = resolveEditorHost(context)
  const editorHost =
    target?.kind === 'environment'
      ? toRuntimeExecutionHostId(target.environmentId)
      : target?.kind === 'local'
        ? 'local'
        : null
  const presets = useDebugLaunchPresets(context)
  const discoveredConfigs = presets.configs
  const isActive = status === 'starting' || status === 'running' || status === 'stopped'
  const isStopped = status === 'stopped'
  const activeAdapter = manualAdapter ?? inferAdapterForFile(filePath)
  const matchedPreset = presets.selected
  const selectorValue = matchedPreset?.id ?? MANUAL_LAUNCH_PRESET

  const handleLaunch = async (): Promise<void> => {
    const preset = await presets.forLaunch()
    if (preset === undefined) {
      return
    }
    const parsedArgs = argsText.trim().split(/\s+/).filter(Boolean)
    if (preset) {
      void presets.startPreset(preset, {
        ...(parsedArgs.length ? { args: parsedArgs } : {}),
        ...(cwdOverride.trim() ? { cwd: cwdOverride.trim() } : {}),
        ...(extraJson.trim() ? { extraJson: extraJson.trim() } : {})
      })
      return
    }
    const parentDir = filePath.replace(/[\\/][^\\/]+$/, '')
    void startSession(
      {
        name: relativePath || filePath,
        adapter: activeAdapter,
        request: requestMode,
        program: requestMode === 'launch' ? filePath : undefined,
        args: parsedArgs,
        cwd: cwdOverride.trim() || workspaceRoot || parentDir || undefined,
        env: {},
        extraJson: extraJson.trim() || undefined
      },
      context
    )
  }

  useImperativeHandle(launchRef, () => handleLaunch)

  // Step-in targets are debugger-provided (a handful), not an unbounded host list.
  const renderSmartStepTarget = (target: DebugStepInTarget): React.JSX.Element => (
    <Button
      key={target.id}
      type="button"
      size="xs"
      variant="outline"
      onClick={() => void chooseSmartStepTarget(target.id)}
    >
      {target.label}
    </Button>
  )

  const launchLabel =
    (matchedPreset?.request ?? requestMode) === 'attach'
      ? t('auto.components.editor.debug.attachAction', 'Attach')
      : matchedPreset
        ? t('auto.components.editor.debug.debugAction', 'Debug')
        : t('auto.components.editor.debug.debugFileAction', 'Debug File')
  const runLabel = t('projectRun.title', 'Run and Test')
  const executionLabel = isStopped
    ? t('auto.components.editor.debug.continueTitle', 'Continue')
    : t('auto.components.editor.debug.pauseTitle', 'Pause')
  const stopLabel = t('auto.components.editor.debug.stopTitle', 'Stop Debug')
  const moreLabel = t('auto.components.editor.debug.moreActions', 'Run and debug actions')
  const selectClassName =
    'h-7 w-full min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-ring'

  return (
    <>
      <EditorDebugLaunchSlot>
        <div className="flex shrink-0 items-center justify-end gap-0.5">
          {!isActive ? (
            <DebugLaunchConfigPopover
              summary={matchedPreset?.name ?? adapterLabels[activeAdapter]}
              requestMode={requestMode}
              argsText={argsText}
              cwdOverride={cwdOverride}
              extraJson={extraJson}
              onChangeRequestMode={setRequestMode}
              onChangeArgsText={setArgsText}
              onChangeCwdOverride={setCwdOverride}
              onChangeExtraJson={setExtraJson}
            >
              {discoveredConfigs.length > 0 ? (
                <label className="block space-y-1">
                  <span className="text-2xs text-muted-foreground">
                    {t('auto.components.editor.debug.launchPresetLabel', 'Launch Config')}
                  </span>
                  <select
                    value={selectorValue}
                    onChange={(event) => presets.select(event.target.value)}
                    className={selectClassName}
                  >
                    {discoveredConfigs.map((cfg) => (
                      <option key={cfg.id} value={cfg.id}>
                        [{cfg.source}] {cfg.name}
                      </option>
                    ))}
                    <option value={MANUAL_LAUNCH_PRESET}>
                      {t('auto.components.editor.debug.manualConfigOption', 'Custom Adapter...')}
                    </option>
                  </select>
                </label>
              ) : null}
              {!matchedPreset ? (
                <label className="block space-y-1">
                  <span className="text-2xs text-muted-foreground">
                    {t('auto.components.editor.debug.adapterLabel', 'Debug Adapter')}
                  </span>
                  <select
                    value={activeAdapter}
                    onChange={(event) => {
                      const adapter = ADAPTER_IDS.find((id) => id === event.target.value)
                      if (adapter) {
                        setManualAdapter(adapter)
                      }
                    }}
                    className={selectClassName}
                  >
                    {ADAPTER_IDS.map((id) => (
                      <option key={id} value={id}>
                        {adapterLabels[id]}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </DebugLaunchConfigPopover>
          ) : null}
          {worktreeId && (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={runLabel}
              title={runLabel}
              disabled={!editorHost}
              onClick={() =>
                editorHost && openWorkspaceEditorDialog('project-run', worktreeId, editorHost)
              }
            >
              <Play aria-hidden="true" />
            </Button>
          )}

          {isActive ? (
            <>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={executionLabel}
                title={executionLabel}
                disabled={status === 'starting'}
                onClick={isStopped ? resume : pause}
              >
                {isStopped ? (
                  <Play aria-hidden="true" className="text-status-success" />
                ) : (
                  <Pause aria-hidden="true" />
                )}
              </Button>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={stopLabel}
                title={stopLabel}
                onClick={stopSession}
              >
                <Square aria-hidden="true" className="fill-destructive text-destructive" />
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={launchLabel}
              title={launchLabel}
              disabled={presets.loading}
              onClick={handleLaunch}
            >
              <Bug aria-hidden="true" className="text-status-success" />
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={moreLabel}
                title={moreLabel}
              >
                <Ellipsis aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {worktreeId && (
                <DropdownMenuItem
                  disabled={!editorHost}
                  onSelect={() =>
                    editorHost &&
                    openWorkspaceEditorDialog('project-problems', worktreeId, editorHost)
                  }
                >
                  <ListChecks aria-hidden="true" />
                  {t('projectProblems.title', 'Workspace problems')}
                </DropdownMenuItem>
              )}
              {!isActive ? (
                <DropdownMenuItem onSelect={() => setAttachOpen(true)}>
                  <Plug aria-hidden="true" />
                  {t('auto.components.editor.debug.attachProcessTitle', 'Attach to Process')}
                </DropdownMenuItem>
              ) : null}
              {worktreeId || !isActive ? <DropdownMenuSeparator /> : null}
              <DropdownMenuCheckboxItem
                checked={breakpointsMuted}
                onCheckedChange={(muted) => void setBreakpointsMuted(muted)}
              >
                {t('auto.components.editor.debug.muteBreakpointsTitle', 'Mute Breakpoints')}
              </DropdownMenuCheckboxItem>
              <DropdownMenuItem onSelect={() => setBreakpointsOpen(true)}>
                <CircleDot aria-hidden="true" />
                {t('auto.components.editor.debug.viewBreakpointsTitle', 'View Breakpoints')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </EditorDebugLaunchSlot>

      {lastError ? (
        <div
          role="alert"
          className="scrollbar-sleek max-h-24 overflow-auto border-b border-border bg-card px-3 py-1 text-xs wrap-anywhere text-destructive"
        >
          {lastError}
        </div>
      ) : null}
      <DebugMissingAdapterBanner context={context} />

      {smartStep && !smartStep.inline ? (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 bg-background/80 px-3 py-1 text-xs">
          <span className="text-[11px] font-medium text-muted-foreground">
            {t('auto.components.editor.debug.smartStepPrompt', 'Step into:')}
          </span>
          {smartStep.targets.map(renderSmartStepTarget)}
          <Button type="button" size="xs" variant="ghost" onClick={cancelSmartStep}>
            {t('auto.components.editor.debug.cancelAction', 'Cancel')}
          </Button>
        </div>
      ) : null}

      <DebugAttachProcessDialog
        open={attachOpen}
        onOpenChange={setAttachOpen}
        workspaceRoot={workspaceRoot}
        context={context}
      />
      <DebugBreakpointsDialog open={breakpointsOpen} onOpenChange={setBreakpointsOpen} />
    </>
  )
}
