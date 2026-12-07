import { useEffect, useRef, type MutableRefObject } from 'react'

export function useMountedEffect(mountedRef: MutableRefObject<boolean>): void {
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])
}

export function useMountedRef(initial = true): MutableRefObject<boolean> {
  const mountedRef = useRef(initial)
  useMountedEffect(mountedRef)
  return mountedRef
}
