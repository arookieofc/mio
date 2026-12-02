import type {
  OpenIdeaCompletion,
  OpenIdeaPosition
} from '../../../shared/rpc-contract/editor/openidea-params'
import { getAppEnvironment, hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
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

export async function completeOpenIdeaSnapshot(
  binary: string,
  root: string,
  path: string,
  text: string,
  pos: OpenIdeaPosition
): Promise<OpenIdeaCompletion[]> {
  let project = projects.get(root)
  if (!project) {
    if (!registeredShutdown && hasAppEnvironment()) {
      getAppEnvironment().onWillQuit(closeProjects)
      registeredShutdown = true
    }
    project = { server: openProject(binary, root), users: 0, nextRequest: 1 }
    projects.set(root, project)
  }
  clearTimeout(project.idle)
  project.users++
  try {
    const server = await project.server
    return await server.invoke<OpenIdeaCompletion[]>('lsp_snapshot_completion', {
      path,
      text,
      pos,
      request: project.nextRequest++
    })
  } finally {
    const server = await project.server.catch(() => null)
    project.users--
    if (!server || server.closed) {
      if (projects.get(root) === project) {
        projects.delete(root)
      }
    } else if (project.users === 0 && projects.get(root) === project) {
      project.idle = setTimeout(() => {
        projects.delete(root)
        server.close()
      }, 120_000)
      project.idle.unref()
    }
  }
}
