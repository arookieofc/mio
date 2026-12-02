import { useEffect, useState } from 'react'
import {
  resolveEditorHost,
  type OpenIdeaEditorContext
} from '@/lib/editor/file-operations/editor-language-host'
import type { DebugDiscoveredLaunchConfig } from '@/store/debug/debug-session-types'
import { invokeNative, isTauriNativeHost } from '@/web/tauri-native-host'

export function useDebugLaunchPresets(
  context: OpenIdeaEditorContext | undefined
): DebugDiscoveredLaunchConfig[] {
  const local = Boolean(
    context && resolveEditorHost(context)?.kind === 'local' && isTauriNativeHost()
  )
  const file = context?.filePath
  const root = context?.workspaceRoot
  const [result, setResult] = useState<{
    file: string
    root?: string | null
    configs: DebugDiscoveredLaunchConfig[]
  }>()
  useEffect(() => {
    if (!local || !file) {
      return
    }
    let current = true
    void invokeNative<DebugDiscoveredLaunchConfig[]>('poc_debug_discover_launch_configs', {
      workspaceRoot: root,
      activeFile: file
    })
      .then((configs) => {
        if (current) {
          setResult({ file, root, configs })
        }
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [file, root, local])
  return local && result && result.file === file && result.root === root ? result.configs : []
}
