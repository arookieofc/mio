import { describe, expect, it } from 'vitest'
import type { MioProfileCloudSummary } from '../../../../shared/mio-profiles/mio-profiles'
import { appRailAccount } from './AppRailAccountMenu'

const CLOUD: MioProfileCloudSummary = {
  cloudProfileId: 'c1',
  userId: 'u1',
  email: 'alex@example.com',
  displayName: 'Alex Chen',
  linkedAt: 1
}

describe('appRailAccount', () => {
  it('prefers the display name, then the email, then the fallback', () => {
    expect(appRailAccount(CLOUD, 'Mio account')).toEqual({
      name: 'Alex Chen',
      email: 'alex@example.com',
      initial: 'A'
    })
    expect(appRailAccount({ ...CLOUD, displayName: '  ' }, 'Mio account').name).toBe(
      'alex@example.com'
    )
    expect(appRailAccount(undefined, 'Mio account')).toEqual({
      name: 'Mio account',
      email: undefined,
      initial: 'M'
    })
  })
})
