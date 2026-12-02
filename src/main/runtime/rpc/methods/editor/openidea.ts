import { realpath } from 'node:fs/promises'
import { canonicalProjectPath } from '../../../../editor/openidea/openidea-project-path'
import { OPENIDEA_DEBUG_METHODS } from './openidea-debug'
import { OpenIdeaDocumentParams } from '../../../../../shared/rpc-contract/editor/openidea-document'
import { rpcCallerOperationKey } from '../../callers/rpc-caller-identity'
import type { RpcContext } from '../../core'
import { resolveOpenIdeaWorkspace } from './openidea-workspace'
import { searchOpenIdeaSymbols } from '../../../../editor/openidea/openidea-project-symbols'
import {
  OpenIdeaCompletionParams,
  OpenIdeaSymbolSearchParams
} from '../../../../../shared/rpc-contract/editor/openidea-params'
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
    return {
      binary,
      workspace: target.worktree.id,
      root: await realpath(target.worktree.path),
      file: target.path
    }
  }
  const root = await realpath(target.worktree.path)
  const file = await canonicalProjectPath(root, target.path)
  return { binary, root, file, workspace: target.worktree.id }
}

export const OPENIDEA_METHODS = [
  ...OPENIDEA_DEBUG_METHODS,
  defineMethod({
    name: 'editor.openIdeaStatus',
    permission: 'workspace',
    params: null,
    handler: () => ({
      configured: Boolean(configuredOpenIdeaServer()),
      documentProtocol: 1,
      navigationProtocol: 1,
      renameProtocol: 1,
      debugProtocol: 1
    })
  }),
  defineMethod({
    name: 'editor.projectSymbols',
    permission: 'workspace',
    params: OpenIdeaSymbolSearchParams,
    handler: async ({ worktree, query }, ctx) => {
      const binary = configuredOpenIdeaServer()
      if (!binary) {
        throw new Error('OpenIDEA server is not configured on this host')
      }
      const { root, caller } = await resolveOpenIdeaWorkspace(ctx, worktree)
      return searchOpenIdeaSymbols(binary, root, caller, query)
    }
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
      const { binary, root, file, workspace } = await resolveEditorFile(
        runtime,
        params,
        params.operation.kind === 'close'
      )
      return runOpenIdeaDocumentOperation(
        binary,
        root,
        file,
        rpcCallerOperationKey(caller),
        params.operation,
        workspace
      )
    }
  })
]
