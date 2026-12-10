import { useCallback, type RefObject } from 'react'

export function useCancelAnimationFrame(frameRef: RefObject<number | null>) {
  return useCallback((): void => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
  }, [frameRef])
}
