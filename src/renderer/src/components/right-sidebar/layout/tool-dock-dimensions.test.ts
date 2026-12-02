import { describe, expect, it } from 'vitest'
import { getNextSidebarResizeWidth } from '@/hooks/useSidebarResize'
import { toolDockDimensions } from './right-sidebar-width'

describe('tool dock sizing', () => {
  it('restores the preferred content width after crossing the overlay breakpoint', () => {
    expect(toolDockDimensions(360, 40, 480)).toEqual({ overlay: true, maxWidth: 320, width: 320 })
    expect(toolDockDimensions(840, 40, 480)).toEqual({ overlay: false, maxWidth: 480, width: 480 })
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
