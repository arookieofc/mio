import { useEffect } from 'react'

import { useAppStore } from '@/store/index'

export function useSourceControlActionAgentInventory(enabled = true): void {
  const ensure = useAppStore((state) => state.ensureNativeDetectedAgents)
  useEffect(() => {
    if (enabled) {
      void ensure()
    }
  }, [enabled, ensure])
}
