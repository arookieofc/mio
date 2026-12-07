import { realpath } from 'node:fs/promises'
import { compareOpenIdeaDirectories } from '../../../../editor/openidea/openidea-directory-compare'
import { configuredOpenIdeaServer } from '../../../../editor/openidea/openidea-server'
import { OpenIdeaDirectoryCompareParams } from '../../../../../shared/rpc-contract/editor/openidea-directory-compare'
import { defineMethod } from '../../core'
import { remoteFileContentBudget } from '../files/files-remote-content-budget'
import { resolveOpenIdeaWorkspace } from './openidea-workspace'

export const OPENIDEA_DIRECTORY_COMPARE_METHODS = [
  defineMethod({
    name: 'editor.compareDirectories',
    permission: 'workspace',
    params: OpenIdeaDirectoryCompareParams,
    handler: async ({ worktree, expectedRoot, ...paths }, ctx) => {
      const binary = await configuredOpenIdeaServer()
      const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
      if (!binary || owner.root !== (await realpath(expectedRoot))) {
        return { kind: 'unavailable' }
      }
      return compareOpenIdeaDirectories(
        binary,
        owner,
        paths,
        remoteFileContentBudget(ctx.clientKind, ctx.requestId),
        ctx.signal
      )
    }
  })
]
