import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react'

function writeLatest<T>(latest: MutableRefObject<T>, value: T): void {
  latest.current = value
}

export function useLatestRefEffect<T>(latest: MutableRefObject<T>, value: T): void {
  useEffect(() => {
    writeLatest(latest, value)
  }, [latest, value])
}

export function useLatestLayoutRefEffect<T>(latest: MutableRefObject<T>, value: T): void {
  useLayoutEffect(() => {
    writeLatest(latest, value)
  }, [latest, value])
}

export function useLatestRefEffectAlways<T>(latest: MutableRefObject<T>, value: T): void {
  useEffect(() => {
    writeLatest(latest, value)
  })
}

export function useLatestLayoutRefEffectAlways<T>(latest: MutableRefObject<T>, value: T): void {
  useLayoutEffect(() => {
    writeLatest(latest, value)
  })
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
