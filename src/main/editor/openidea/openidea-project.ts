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

async function openProject(binary: string, root: string) {
  const server = startOpenIdeaServer(binary)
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

async function withProject<T>(
  binary: string,
  root: string,
  owner: string,
  run: (project: Project, server: Awaited<Project['server']>) => Promise<T>
): Promise<T> {
  const key = JSON.stringify([root, owner])
  let project = projects.get(key)
  if (!project) {
    if (!registeredShutdown && hasAppEnvironment()) {
      getAppEnvironment().onWillQuit(closeProjects)
      registeredShutdown = true
    }
    project = {
      server: openProject(binary, root),
      users: 0,
      nextRequest: 1,
      documents: new OpenIdeaDocuments()
    }
    projects.set(key, project)
  }
  clearTimeout(project.idle)
  project.users++
  try {
    return await run(project, await project.server)
  } finally {
    const server = await project.server.catch(() => null)
    project.users--
    if (!server || server.closed) {
      if (projects.get(key) === project) {
        projects.delete(key)
      }
    } else if (project.users === 0 && projects.get(key) === project) {
      project.idle = setTimeout(() => {
        projects.delete(key)
        server.close()
      }, 120_000)
      project.idle.unref()
    }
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
  operation: OpenIdeaDocumentOperation
): Promise<OpenIdeaDocumentResult> {
  if (operation.kind !== 'open' && !projects.has(JSON.stringify([root, owner]))) {
    return { kind: 'expired' }
  }
  return withProject(binary, root, owner, (project, server) =>
    project.documents.run(server, path, operation)
  )
}
