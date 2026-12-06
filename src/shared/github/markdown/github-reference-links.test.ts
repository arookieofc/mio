import { describe, expect, it } from 'vitest'
import { githubReferenceRepo } from './github-reference-links'

describe('githubReferenceRepo', () => {
  const upstream = { owner: 'stablyai', repo: 'orca' }

  it('prefers origin by default even when an upstream fork parent is known', () => {
    expect(githubReferenceRepo({ upstream }, 'arookieofc/mio')).toEqual({
      owner: 'arookieofc',
      repo: 'mio'
    })
    expect(
      githubReferenceRepo({ upstream, issueSourcePreference: 'auto' }, 'arookieofc/mio')
    ).toEqual({
      owner: 'arookieofc',
      repo: 'mio'
    })
    expect(
      githubReferenceRepo({ upstream, issueSourcePreference: 'origin' }, 'arookieofc/mio')
    ).toEqual({
      owner: 'arookieofc',
      repo: 'mio'
    })
  })

  it('uses upstream only when issueSourcePreference explicitly selects upstream', () => {
    expect(
      githubReferenceRepo({ upstream, issueSourcePreference: 'upstream' }, 'arookieofc/mio')
    ).toEqual({
      owner: 'stablyai',
      repo: 'orca'
    })
  })

  it('falls back to origin when upstream preference is set without an upstream repo', () => {
    expect(githubReferenceRepo({ issueSourcePreference: 'upstream' }, 'arookieofc/mio')).toEqual({
      owner: 'arookieofc',
      repo: 'mio'
    })
  })

  it('returns null for non-github.com hosts', () => {
    expect(
      githubReferenceRepo({ upstream, issueSourcePreference: 'upstream' }, 'ghe.corp/team/app')
    ).toBeNull()
  })
})
