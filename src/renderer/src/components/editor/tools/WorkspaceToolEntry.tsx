import { useEffect, useState, type ReactNode } from 'react'
import { Cpu, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import {
  resolveEditorHost,
  type OpenIdeaEditorContext
} from '@/lib/editor/file-operations/editor-language-host'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { useAppStore } from '@/store'
import { isTauriNativeHost } from '@/web/tauri-native-host'
import {
  parseExecutionHostId,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { ProjectTool } from '../../../../../shared/rpc-contract/editor/openidea-tools'

export function WorkspaceToolEntry({
  context,
  workspace,
  kind,
  language,
  children
}: {
  context?: OpenIdeaEditorContext
  workspace?: { worktreeId: string; hostId: ExecutionHostId }
  kind: ProjectTool['kind']
  language?: string
  children?: ReactNode
}) {
  const t = useTranslate()
  const target = context ? resolveEditorHost(context) : null
  const hostId = context
    ? target?.kind === 'environment'
      ? toRuntimeExecutionHostId(target.environmentId)
      : target?.kind === 'local'
        ? 'local'
        : null
    : workspace?.hostId
  const tree = context ? context.worktreeId : workspace?.worktreeId
  const [legacy, setLegacy] = useState<{ tree: string; installable: boolean } | null>(null)
  const toolsOpen = useAppStore((s) => s.activeModal === 'project-tools')
  useEffect(() => {
    if (hostId !== 'local' || !tree || !isTauriNativeHost()) {
      return
    }
    let current = true
    void callRuntimeRpc<{ configured: boolean; serviceInstallProtocol?: number }>(
      { kind: 'local' },
      'editor.openIdeaStatus',
      {},
      { wake: false }
    )
      .then((status) => {
        if (current) {
          setLegacy(
            status.configured ? null : { tree, installable: Boolean(status.serviceInstallProtocol) }
          )
        }
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [hostId, tree, toolsOpen])
  const localFallback = hostId === 'local' && tree && legacy?.tree === tree
  if (
    isTauriNativeHost() &&
    ((!tree && (!context || hostId === 'local')) || (localFallback && !legacy?.installable))
  ) {
    return <>{children}</>
  }
  const available = Boolean(
    tree && hostId && (hostId === 'local' || parseExecutionHostId(hostId)?.kind === 'runtime')
  )
  const label = localFallback
    ? t('ideTools.installService', 'Install IDE service')
    : kind === 'debugger'
      ? t('ideTools.debuggers', 'Debug adapters')
      : t('ideTools.servers', 'Language servers')
  return (
    <>
      {localFallback && children}
      <Button
        type="button"
        size="xs"
        variant="ghost"
        disabled={!available}
        onClick={() => {
          if (!available || !tree || !hostId) {
            return
          }
          const parsed = parseExecutionHostId(hostId)
          useAppStore.getState().openModal('project-tools', {
            worktreeId: tree,
            hostId,
            toolKind: kind,
            language,
            pairingRevision:
              parsed?.kind === 'runtime'
                ? getRuntimeEnvironmentRevision(parsed.environmentId)
                : undefined
          })
        }}
      >
        {kind === 'debugger' ? <Wrench /> : <Cpu />}
        {label}
      </Button>
    </>
  )
}
