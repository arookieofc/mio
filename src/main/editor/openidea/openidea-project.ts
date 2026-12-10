import type {
  OpenIdeaCompletion,
  OpenIdeaPosition
} from '../../../shared/rpc-contract/editor/openidea-params'
import type {
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult
} from '../../../shared/rpc-contract/editor/openidea-document'
import { getAppEnvironment, hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { OpenIdeaDocuments } from './openidea-documents'
import { startOpenIdeaServer } from './openidea-server'
import { OpenIdeaLibrarySources } from './openidea-library-sources'
import type { OpenIdeaLibrarySourceResult } from '../../../shared/rpc-contract/editor/openidea-library-source'
import type { OpenIdeaLibraryTreeOperation } from '../../../shared/rpc-contract/editor/openidea-library-tree'

async function openProject(binary: string, root: string, dedicatedDebugger: boolean) {
  const server = startOpenIdeaServer(binary, dedicatedDebugger)
  try {
    await server.initialize()
    await server.invoke('open_project', { path: root })
    return server
  } catch (error) {
    server.close()
    throw error
  }
}

type Project = {
  server: ReturnType<typeof openProject>
  users: number
  idle?: NodeJS.Timeout
  documents: OpenIdeaDocuments
  libraries: OpenIdeaLibrarySources
  nextRequest: number
}
const projects = new Map<string, Project>()
let registeredShutdown = false

function closeProjects(): void {
  for (const project of projects.values()) {
    clearTimeout(project.idle)
    void project.server.then(
      (server) => server.close(),
      () => {}
    )
  }
  projects.clear()
  registeredShutdown = false
}

export async function acquireOpenIdeaProject(
  binary: string,
  root: string,
  owner: string,
  purpose: 'editor' | 'debugger' = 'editor'
) {
  const dedicatedDebugger = purpose === 'debugger' && process.platform === 'win32'
  const key = JSON.stringify(dedicatedDebugger ? [root, owner, purpose] : [root, owner])
  let project = projects.get(key)
  if (!project) {
    if (!registeredShutdown && hasAppEnvironment()) {
      getAppEnvironment().onWillQuit(closeProjects)
      registeredShutdown = true
    }
    project = {
      server: openProject(binary, root, dedicatedDebugger),
      users: 0,
      nextRequest: 1,
      documents: new OpenIdeaDocuments(root),
      libraries: new OpenIdeaLibrarySources(root)
    }
    projects.set(key, project)
  }
  clearTimeout(project.idle)
  project.users++
  const retained = project
  const server = await retained.server.catch((error: unknown) => {
    retained.users--
    if (projects.get(key) === retained) {
      projects.delete(key)
    }
    throw error
  })
  let released = false
  const release = () => {
    if (released) {
      return
    }
    released = true
    retained.users--
    if (projects.get(key) !== retained) {
      return
    }
    if (server.closed || (dedicatedDebugger && retained.users === 0)) {
      projects.delete(key)
      server.close()
    } else if (retained.users === 0) {
      const delay = Math.max(120_000, retained.documents.editHistory.expiresAt - Date.now())
      retained.idle = setTimeout(() => {
        projects.delete(key)
        server.close()
      }, delay)
      retained.idle.unref()
    }
  }
  return { project: retained, server, release }
}

async function withProject<T>(
  binary: string,
  root: string,
  owner: string,
  run: (project: Project, server: Awaited<Project['server']>) => Promise<T>
): Promise<T> {
  const held = await acquireOpenIdeaProject(binary, root, owner)
  try {
    return await run(held.project, held.server)
  } finally {
    held.release()
  }
}

export function completeOpenIdeaSnapshot(
  binary: string,
  root: string,
  path: string,
  text: string,
  pos: OpenIdeaPosition,
  owner: string
): Promise<OpenIdeaCompletion[]> {
  return withProject(binary, root, JSON.stringify(['snapshot', owner]), (project, server) =>
    server.invoke<OpenIdeaCompletion[]>('lsp_snapshot_completion', {
      path,
      text,
      pos,
      request: project.nextRequest++
    })
  )
}

export async function runOpenIdeaDocumentOperation(
  binary: string,
  root: string,
  path: string,
  owner: string,
  operation: OpenIdeaDocumentOperation,
  workspace: string
): Promise<OpenIdeaDocumentResult> {
  if (
    operation.kind !== 'open' &&
    operation.kind !== 'openDisk' &&
    !projects.has(JSON.stringify([root, owner]))
  ) {
    return { kind: 'expired' }
  }
  return withProject(binary, root, owner, async (project, server) => {
    const result = await project.documents.run(server, path, operation, workspace)
    if (
      operation.kind !== 'navigate' ||
      operation.action === 'references' ||
      result.kind !== 'locations'
    ) {
      return result
    }
    const items = await project.libraries.identifyLocations(server, workspace, result.items)
    return { ...result, items }
  })
}

export function browseOpenIdeaLibraries(
  binary: string,
  root: string,
  caller: string,
  workspace: string,
  operation: OpenIdeaLibraryTreeOperation
) {
  return withProject(binary, root, caller, (project, server) =>
    project.libraries.browse(server, workspace, operation)
  )
}

export async function readOpenIdeaLibrarySource(
  binary: string,
  root: string,
  caller: string,
  workspace: string,
  handle: string
): Promise<OpenIdeaLibrarySourceResult> {
  if (!projects.has(JSON.stringify([root, caller]))) {
    return { kind: 'unavailable' }
  }
  return withProject(binary, root, caller, (project, server) =>
    project.libraries.read(server, workspace, handle)
  )
}
