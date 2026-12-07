import { realpath } from 'node:fs/promises'
import { configuredOpenIdeaServer } from '../../../../editor/openidea/openidea-server'
import { runOpenIdeaStructuralSearch } from '../../../../editor/openidea/openidea-structural-search'
import { OpenIdeaStructuralParams } from '../../../../../shared/rpc-contract/editor/openidea-structural'
import { defineMethod } from '../../core'
import { resolveOpenIdeaWorkspace } from './openidea-workspace'

export const OPENIDEA_STRUCTURAL_METHODS = [
  defineMethod({
    name: 'editor.structuralSearch',
    permission: 'workspace',
    params: OpenIdeaStructuralParams,
    handler: async ({ worktree, expectedRoot, operation }, ctx) => {
      const binary = await configuredOpenIdeaServer()
      const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
      if (!binary || owner.root !== (await realpath(expectedRoot))) {
        return { kind: 'unavailable' }
      }
      return runOpenIdeaStructuralSearch(binary, owner, operation, ctx.signal)
    }
  })
]
