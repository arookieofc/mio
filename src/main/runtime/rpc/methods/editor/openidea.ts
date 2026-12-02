import { realpath } from 'node:fs/promises'
import { relative, isAbsolute, sep } from 'node:path'
import { OpenIdeaCompletionParams } from '../../../../../shared/rpc-contract/editor/openidea-params'
import { configuredOpenIdeaServer } from '../../../../editor/openidea/openidea-server'
import { completeOpenIdeaSnapshot } from '../../../../editor/openidea/openidea-project'
import { requireLocalRuntimeFileRoute, resolveFileExplorerPath } from '../../../files/file-target'
import { defineMethod } from '../../core'

export const OPENIDEA_METHODS = [
  defineMethod({
    name: 'editor.openIdeaStatus',
    permission: 'workspace',
    params: null,
    handler: () => ({ configured: Boolean(configuredOpenIdeaServer()) })
  }),
  defineMethod({
    name: 'editor.complete',
    permission: 'workspace',
    params: OpenIdeaCompletionParams,
    handler: async (params, { runtime }) => {
      const binary = configuredOpenIdeaServer()
      if (!binary) {
        throw new Error('OpenIDEA server is not configured')
      }
      const target = await resolveFileExplorerPath(runtime, params.worktree, params.relativePath)
      requireLocalRuntimeFileRoute(target)
      const [root, file] = await Promise.all([
        realpath(target.worktree.path),
        realpath(target.path)
      ])
      const within = relative(root, file)
      if (!within || within === '..' || within.startsWith(`..${sep}`) || isAbsolute(within)) {
        throw new Error('File is outside the IDE project')
      }
      return completeOpenIdeaSnapshot(binary, root, file, params.text, params.pos)
    }
  })
]
