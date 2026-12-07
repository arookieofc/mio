import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { removeTempDirs } from '../../../../shared/testing/remove-temp-dirs.test-support'
import { forgetEnvironmentMetadata } from './runtime-environment-metadata-cleanup'

describe('forgetEnvironmentMetadata', () => {
  let userDataPath: string
  beforeEach(() => {
    userDataPath = mkdtempSync(join(tmpdir(), 'mio-env-metadata-'))
  })
  afterEach(async () => {
    await removeTempDirs([userDataPath])
  })

  it('drops the removed environment from the relay and chat-history files only', async () => {
    writeFileSync(
      join(userDataPath, 'relayed-phone-servers.json'),
      JSON.stringify(['env-a', 'env-b'])
    )
    writeFileSync(
      join(userDataPath, 'desktop-chat-creation-history.json'),
      JSON.stringify({ 'env-a': ['session-1'], 'env-b': ['session-2'] })
    )

    await forgetEnvironmentMetadata(userDataPath, 'env-a')

    expect(readJson(join(userDataPath, 'relayed-phone-servers.json'))).toEqual(['env-b'])
    expect(readJson(join(userDataPath, 'desktop-chat-creation-history.json'))).toEqual({
      'env-b': ['session-2']
    })
  })

  it('leaves a missing metadata file absent instead of failing the removal', async () => {
    await expect(forgetEnvironmentMetadata(userDataPath, 'env-a')).resolves.toBeUndefined()
  })
})

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'))
}
