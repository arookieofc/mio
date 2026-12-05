import { expect, it } from 'vitest'
import { applyDefaultOnStatusBarItems, migrateStatusBarItems } from './status-bar-defaults'

it('keeps Antigravity while migrating retired Gemini items', () => {
  expect(migrateStatusBarItems(['claude', 'antigravity', 'gemini'])).toEqual([
    'claude',
    'antigravity'
  ])
})

it('restores Antigravity once without overriding a later removal', () => {
  const restored = applyDefaultOnStatusBarItems({
    statusBarItems: ['claude']
  })
  expect(restored.items).toContain('antigravity')
  expect(restored.flags._antigravityStatusBarDefaultRestored).toBe(true)

  const laterRemoval = applyDefaultOnStatusBarItems({
    statusBarItems: ['claude'],
    _antigravityStatusBarDefaultRestored: true
  })
  expect(laterRemoval.items).not.toContain('antigravity')
})
