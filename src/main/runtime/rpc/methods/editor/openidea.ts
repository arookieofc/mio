import { OpenIdeaProblemsParams } from '../../../../../shared/rpc-contract/editor/openidea-problems'
import { inspectProjectProblems } from '../../../../editor/openidea/openidea-project-problems'
import { OpenIdeaFileMoveParams } from '../../../../../shared/rpc-contract/editor/openidea-file-move'
import { runFileMove } from '../../../../editor/openidea/openidea-file-move'
import {
  OpenIdeaToolReadParams,
  OpenIdeaToolInstallParams
} from '../../../../../shared/rpc-contract/editor/openidea-tools'
import {
  readProjectTools,
  readToolInstall,
  manageToolInstall
} from '../../../../editor/openidea/openidea-project-tools'
import { realpath } from 'node:fs/promises'
import { canonicalProjectPath } from '../../../../editor/openidea/openidea-project-path'
import { OPENIDEA_DEBUG_METHODS } from './openidea-debug'
import { OpenIdeaDocumentParams } from '../../../../../shared/rpc-contract/editor/openidea-document'
import { rpcCallerOperationKey } from '../../callers/rpc-caller-identity'
import type { RpcContext } from '../../core'
import { runProjectOperation } from '../../../../editor/openidea/openidea-project-run'
import {
  OpenIdeaRunParams,
  OpenIdeaTrustRunProject
} from '../../../../../shared/rpc-contract/editor/openidea-run'
import { resolveOpenIdeaWorkspace } from './openidea-workspace'
import { searchOpenIdeaSymbols } from '../../../../editor/openidea/openidea-project-symbols'
import {
  OpenIdeaCompletionParams,
  OpenIdeaSymbolSearchParams
} from '../../../../../shared/rpc-contract/editor/openidea-params'
import { configuredOpenIdeaServer } from '../../../../editor/openidea/openidea-server'
import {
  acquireOpenIdeaProject,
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
  const binary = await configuredOpenIdeaServer()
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
    handler: async () => ({
      configured: Boolean(await configuredOpenIdeaServer()),
      documentProtocol: 1,
      navigationProtocol: 1,
      semanticViewsProtocol: 2,
      renameProtocol: 1,
      quickFixProtocol: 1,
      documentActionsProtocol: 1,
      fileMoveProtocol: 1,
      toolsProtocol: 1,
      serviceInstallProtocol: 1,
      dataBreakpointsProtocol: 1,
      debugPresetsProtocol: 1,
      debugProtocol: 1
    })
  }),
  defineMethod({
    name: 'editor.refactorFileMove',
    permission: 'workspace',
    params: OpenIdeaFileMoveParams,
    handler: async ({ worktree, expectedRoot, operation }, ctx) => {
      const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
      if (owner.root !== (await realpath(expectedRoot))) {
        throw new Error('The workspace directory changed.')
      }
      const binary = await configuredOpenIdeaServer()
      if (!binary) {
        throw new Error('The workspace IDE service is unavailable.')
      }
      return runFileMove(binary, owner, operation)
    }
  }),
  defineMethod({
    name: 'editor.trustRunProject',
    permission: 'host-admin',
    params: OpenIdeaTrustRunProject,
    handler: async ({ worktree, expectedRoot }, ctx) => {
      const binary = await configuredOpenIdeaServer()
      const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
      if (!binary || owner.root !== expectedRoot) {
        throw new Error('The project changed. Refresh its trust status.')
      }
      const held = await acquireOpenIdeaProject(binary, owner.root, owner.caller)
      try {
        await held.server.invoke('project_trust_set', {
          path: owner.root,
          trusted: true,
          folder: false
        })
        return { trusted: true }
      } finally {
        held.release()
      }
    }
  }),
  defineMethod({
    name: 'editor.projectTools',
    permission: 'workspace',
    params: OpenIdeaToolReadParams,
    handler: async ({ worktree, handle }, ctx) => {
      const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
      if (handle) {
        return readToolInstall(owner, handle)
      }
      const binary = await configuredOpenIdeaServer()
      return readProjectTools(binary, owner)
    }
  }),
  defineMethod({
    name: 'editor.installProjectTool',
    permission: 'host-admin',
    params: OpenIdeaToolInstallParams,
    handler: async ({ worktree, operation }, ctx) => {
      const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
      const binary = await configuredOpenIdeaServer()
      return manageToolInstall(binary, owner, operation)
    }
  }),
  defineMethod({
    name: 'editor.projectProblems',
    permission: 'workspace',
    params: OpenIdeaProblemsParams,
    handler: async ({ worktree, operation }, ctx) => {
      const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
      const binary = await configuredOpenIdeaServer()
      if (!binary) {
        throw new Error('Configure the IDE service on this workspace host to inspect code.')
      }
      return inspectProjectProblems(binary, owner, operation)
    }
  }),
  defineMethod({
    name: 'editor.projectRun',
    permission: 'workspace',
    params: OpenIdeaRunParams,
    handler: async ({ worktree, operation }, ctx) => {
      const binary = await configuredOpenIdeaServer()
      if (!binary) {
        throw new Error('Configure OpenIDEA on the workspace host to run projects.')
      }
      return runProjectOperation(binary, await resolveOpenIdeaWorkspace(ctx, worktree), operation)
    }
  }),
  defineMethod({
    name: 'editor.projectSymbols',
    permission: 'workspace',
    params: OpenIdeaSymbolSearchParams,
    handler: async ({ worktree, query }, ctx) => {
      const binary = await configuredOpenIdeaServer()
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
