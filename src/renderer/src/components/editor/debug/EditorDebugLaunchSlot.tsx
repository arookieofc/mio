import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export const EditorDebugLaunchTarget = createContext<HTMLDivElement | null>(null)

export function EditorDebugLaunchSlot({ children }: { children: ReactNode }): ReactNode {
  const target = useContext(EditorDebugLaunchTarget)
  return target ? createPortal(children, target) : children
}
