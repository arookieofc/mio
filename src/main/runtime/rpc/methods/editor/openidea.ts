import { realpath } from 'node:fs/promises'
import { relative, isAbsolute, sep } from 'node:path'
import { OpenIdeaDocumentParams } from '../../../../../shared/rpc-contract/editor/openidea-document'
import { rpcCallerOperationKey } from '../../callers/rpc-caller-identity'
import type { RpcContext } from '../../core'
import { OpenIdeaCompletionParams } from '../../../../../shared/rpc-contract/editor/openidea-params'
import { configuredOpenIdeaServer } from '../../../../editor/openidea/openidea-server'
import {
  completeOpenIdeaSnapshot,
  runOpenIdeaDocumentOperation
} from '../../../../editor/openidea/openidea-project'
import { requireLocalRuntimeFileRoute, resolveFileExplorerPath } from '../../../files/file-target'
import { defineMethod } from '../../core'

async function resolveEditorFile(
  runtime: RpcContext['runtime'],
  params: { worktree: string; relativePath: string },
  closing = false
) {
  const binary = configuredOpenIdeaServer()
  if (!binary) {
    throw new Error('OpenIDEA server is not configured')
  }
  const target = await resolveFileExplorerPath(runtime, params.worktree, params.relativePath)
  requireLocalRuntimeFileRoute(target)
  if (closing) {
    return { binary, root: await realpath(target.worktree.path), file: target.path }
  }
  const [root, file] = await Promise.all([realpath(target.worktree.path), realpath(target.path)])
  const within = relative(root, file)
  if (!within || within === '..' || within.startsWith(`..${sep}`) || isAbsolute(within)) {
    throw new Error('File is outside the IDE project')
  }
  return { binary, root, file }
}

export const OPENIDEA_METHODS = [
  defineMethod({
    name: 'editor.openIdeaStatus',
    permission: 'workspace',
    params: null,
    handler: () => ({ configured: Boolean(configuredOpenIdeaServer()), documentProtocol: 1 })
  }),
  defineMethod({
    name: 'editor.complete',
    permission: 'workspace',
    params: OpenIdeaCompletionParams,
    handler: async (params, { runtime, caller }) => {
      if (!caller) {
        throw new Error('Editor document owner unavailable')
      }
      const { binary, root, file } = await resolveEditorFile(runtime, params)
      return completeOpenIdeaSnapshot(
        binary,
        root,
        file,
        params.text,
        params.pos,
        rpcCallerOperationKey(caller)
      )
    }
  }),
  defineMethod({
    name: 'editor.document',
    permission: 'workspace',
    params: OpenIdeaDocumentParams,
    handler: async (params, { runtime, caller }) => {
      if (!caller) {
        throw new Error('Editor document owner unavailable')
      }
      const { binary, root, file } = await resolveEditorFile(
        runtime,
        params,
        params.operation.kind === 'close'
      )
      return runOpenIdeaDocumentOperation(
        binary,
        root,
        file,
        rpcCallerOperationKey(caller),
        params.operation
      )
    }
  })
]
