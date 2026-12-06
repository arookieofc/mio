import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react'

export function useLatestRefEffect<T>(latest: MutableRefObject<T>, value: T): void {
  useEffect(() => {
    latest.current = value
  }, [latest, value])
}

export function useLatestLayoutRefEffect<T>(latest: MutableRefObject<T>, value: T): void {
  useLayoutEffect(() => {
    latest.current = value
  }, [latest, value])
}

export function useLatestRef<T>(value: T): MutableRefObject<T> {
  const latest = useRef(value)
  useLatestRefEffect(latest, value)
  return latest
}

export function useLatestLayoutRef<T>(value: T): MutableRefObject<T> {
  const latest = useRef(value)
  useLatestLayoutRefEffect(latest, value)
  return latest
}
