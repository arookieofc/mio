import { useEffect } from 'react'
import { useAppStore } from '@/store'

export function useContextualToursBlockingSurface(active: boolean): void {
  const setVisible = useAppStore((state) => state.setContextualToursBlockingSurfaceVisible)
  useEffect(() => {
    setVisible(active)
    return () => setVisible(false)
  }, [active, setVisible])
}
