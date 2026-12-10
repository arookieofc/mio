import { realpath } from 'node:fs/promises'
import { canonicalProjectPath } from '../../../../editor/openidea/openidea-project-path'
import { prepareOpenIdeaSaveText } from '../../../../editor/openidea/openidea-save-text'
import { configuredOpenIdeaServer } from '../../../../editor/openidea/openidea-server'
import { normalizeRuntimeRelativePath } from '../../../files/paths/runtime-relative-paths'
import { OpenIdeaSaveTextParams } from '../../../../../shared/rpc-contract/editor/openidea-save-text'
import { defineMethod } from '../../core'
import { resolveOpenIdeaWorkspace } from './openidea-workspace'

export const OPENIDEA_SAVE_TEXT_METHODS = [
  defineMethod({
    name: 'editor.saveTextAction',
    permission: 'workspace',
    params: OpenIdeaSaveTextParams,
    handler: async ({ worktree, expectedRoot, relativePath, text, action }, ctx) => {
      const binary = await configuredOpenIdeaServer()
      if (!binary) {
        return { kind: 'unavailable' }
      }
      const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
      if (owner.root !== (await realpath(expectedRoot))) {
        throw new Error('The workspace directory changed.')
      }
      const path = await canonicalProjectPath(
        owner.root,
        normalizeRuntimeRelativePath(relativePath, owner.root)
      )
      return prepareOpenIdeaSaveText(binary, owner, path, text, action, ctx.signal)
    }
  })
]
