import { describe, expect, it } from 'vitest'
import { extractTerminalFileLinks } from '../../../../../../shared/terminal/links/terminal-links'
import {
  resolveFileLinkTarget,
  type FileLinkHost
} from './terminal-file-link-target'

describe('resolveFileLinkTarget', () => {
  const host: FileLinkHost = {
    cwd: '/Users/u/project',
    worktreeId: 'wt',
    worktreePath: '/Users/u/project'
  }
  const targetFor = (text: string, fileHost = host) => {
    const [link] = extractTerminalFileLinks(text)
    expect(link?.pathText).toBe(text)
    return resolveFileLinkTarget(link!, fileHost)
  }

  it('links a folder printed with a trailing slash like the same folder without one', () => {
    expect(targetFor('/Users/u/Downloads/')).toEqual(targetFor('/Users/u/Downloads'))
  })

  it('limits a folder only its host can expand to a workspace root', () => {
    expect(
      targetFor('~/Downloads/', {
        ...host,
        homeOnHost: true,
        runtimeEnvironmentId: 'env-1'
      })
    ).toMatchObject({ absolutePath: '~/Downloads/', hostWorkspaceRootOnly: true })
  })
})
