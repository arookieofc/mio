import { useEffect, useRef } from 'react'
import { useLatestRefEffectAlways } from '@/hooks/useLatestRef'

/** Settings can close (Escape, Back) without a blur; runs what blur would have saved. */
export function useSaveOnClose(save: (() => void) | null): void {
  const latest = useRef(save)
  useLatestRefEffectAlways(latest, save)
  useEffect(() => () => latest.current?.(), [])
}
