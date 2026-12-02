import { describe, expect, it } from 'vitest'
import { getNextSidebarResizeWidth } from '@/hooks/useSidebarResize'
import { toolDockDimensions } from './right-sidebar-width'

describe('tool dock sizing', () => {
  it('restores the preferred content width after crossing the overlay breakpoint', () => {
    expect(toolDockDimensions(360, 40, 480)).toEqual({ overlay: true, maxWidth: 320, width: 320 })
    expect(toolDockDimensions(840, 40, 480)).toEqual({ overlay: false, maxWidth: 480, width: 480 })
  })
  it('overlays the center when the list leaves too little room, then restores the saved width', () => {
    expect(toolDockDimensions(460, 40, 370)).toEqual({
      overlay: true,
      maxWidth: 420,
      width: 370
    })
    expect(toolDockDimensions(940, 40, 370)).toEqual({
      overlay: false,
      maxWidth: 580,
      width: 370
    })
  })
  it('mirrors a drag and collapses only below half the minimum', () => {
    const drag = {
      startX: 300,
      startWidth: 280,
      minWidth: 220,
      maxWidth: 600,
      collapseBelowHalfMinimum: true
    }
    expect(getNextSidebarResizeWidth({ ...drag, deltaSign: 1, clientX: 129 })).toBe(0)
    expect(getNextSidebarResizeWidth({ ...drag, deltaSign: -1, clientX: 471 })).toBe(0)
    expect(getNextSidebarResizeWidth({ ...drag, deltaSign: 1, clientX: 130 })).toBe(220)
  })
})
