import { stripAnsiEscapeSequences } from '../../../shared/terminal/protocol/escape/ansi-escape-sequences'
import type {
  ProjectTool,
  ProjectToolCatalog,
  ToolInstall,
  ToolInstallOperation
} from '../../../shared/rpc-contract/editor/openidea-tools'
import { acquireOpenIdeaProject } from './openidea-project'

type Owner = { caller: string; root: string; worktreeId: string }
type Server = Awaited<ReturnType<typeof acquireOpenIdeaProject>>['server']
type ToolInfo = Omit<ProjectTool, 'reason'> & {
  unavailableReason?: string
  customError?: string
  installHint?: string
}
type InstallEvent =
  | { type: 'line'; text: string }
  | { type: 'progress'; message: string; fraction: number | null }

async function listTools(server: Server): Promise<ProjectTool[]> {
  const tools = await server.invoke<ToolInfo[]>('tools_list', {})
  return tools
    .filter((tool) => tool.kind === 'languageServer' || tool.kind === 'debugger')
    .map(
      ({
        name,
        displayName,
        kind,
        status,
        languages,
        path,
        version,
        canInstall,
        unavailableReason,
        customError,
        installHint
      }) => ({
        name,
        displayName,
        kind,
        status,
        languages,
        path,
        version,
        canInstall,
        reason: customError || unavailableReason || (!canInstall && installHint) || null
      })
    )
}

function failure(reason: unknown) {
  const message = reason instanceof Error ? reason.message : String(reason)
  try {
    const parsed = JSON.parse(message)
    if (typeof parsed?.message === 'string') {
      return { message: parsed.message, cancelled: parsed.kind === 'cancelled' }
    }
  } catch {
    // Transport and filesystem errors carry plain text.
  }
  return { message, cancelled: false }
}

class Installation {
  readonly snapshot: ToolInstall
  private cancelRequest?: () => Promise<unknown>
  constructor(
    readonly owner: Owner,
    handle: string,
    name: string
  ) {
    this.snapshot = { handle, name, state: 'installing', message: '', fraction: null }
  }

  ownedBy(owner: Owner) {
    return (
      this.owner.caller === owner.caller &&
      this.owner.root === owner.root &&
      this.owner.worktreeId === owner.worktreeId
    )
  }

  async run(binary: string) {
    try {
      const held = await acquireOpenIdeaProject(binary, this.owner.root, this.owner.caller)
      try {
        const server = held.server
        const { trusted } = await server.invoke<{ trusted: boolean }>('project_trust_status', {
          path: this.owner.root
        })
        if (!trusted) {
          throw new Error('Trust this project before installing IDE tools.')
        }
        const tool = (await listTools(server)).find(({ name }) => name === this.snapshot.name)
        if (!tool) {
          throw new Error('This IDE tool is unavailable on the workspace host.')
        }
        if (this.snapshot.state === 'cancelling') {
          this.snapshot.state = 'cancelled'
          return
        }
        if (tool.status !== 'missing') {
          this.snapshot.state = 'installed'
          return
        }
        if (!tool.canInstall) {
          throw new Error(tool.reason || 'This tool requires a manual installation.')
        }
        const channel = server.outputChannel<InstallEvent>((event) => {
          this.snapshot.message = stripAnsiEscapeSequences(
            event.type === 'line' ? event.text : event.message
          )
            .trim()
            .slice(-2048)
          if (event.type === 'progress') {
            this.snapshot.fraction = event.fraction
          }
        })
        this.cancelRequest = () => server.invoke('cancel_request', { id: channel.id })
        try {
          const installed = await server.invoke<ToolInfo>(
            'tools_install',
            {
              name: tool.name,
              request: channel.id,
              onEvent: { $channel: channel.id }
            },
            null
          )
          if (installed.status === 'missing') {
            throw new Error(installed.customError || 'The installed tool could not be located.')
          }
          if (tool.kind === 'languageServer') {
            this.snapshot.state = 'activating'
            this.snapshot.message = ''
            this.snapshot.fraction = null
            const servers = await server.invoke<{ id: number; name: string }[]>('lsp_servers', {})
            for (const instance of servers.filter(({ name }) => name === tool.name)) {
              await server.invoke('lsp_restart', { server: instance.id }, null)
            }
          }
          this.snapshot.state = 'installed'
        } finally {
          this.cancelRequest = undefined
          channel.dispose()
        }
      } finally {
        held.release()
      }
    } catch (reason) {
      const error = failure(reason)
      this.snapshot.state =
        this.snapshot.state === 'activating'
          ? 'activationFailed'
          : error.cancelled
            ? 'cancelled'
            : 'failed'
      this.snapshot.message = error.message.slice(-2048)
    } finally {
      active = undefined
      setTimeout(() => installs.delete(this.snapshot.handle), 15 * 60_000).unref()
    }
  }

  async cancel() {
    if (this.snapshot.state !== 'installing') {
      return
    }
    this.snapshot.state = 'cancelling'
    try {
      await this.cancelRequest?.()
    } catch (error) {
      if (this.snapshot.state === 'cancelling') {
        this.snapshot.state = 'installing'
      }
      throw error
    }
  }
}

const installs = new Map<string, Installation>()
// Project servers on one orcad share OpenIDEA's installed tools and package manager directories.
let active: Installation | undefined

export function readToolInstall(owner: Owner, handle: string): ToolInstall {
  const install = installs.get(handle)
  if (!install?.ownedBy(owner)) {
    throw new Error('Tool installation is unavailable in this workspace.')
  }
  return { ...install.snapshot }
}

export async function readProjectTools(binary: string, owner: Owner): Promise<ProjectToolCatalog> {
  const held = await acquireOpenIdeaProject(binary, owner.root, owner.caller)
  try {
    const status = await held.server.invoke<{ trusted: boolean }>('project_trust_status', {
      path: owner.root
    })
    if (!status.trusted) {
      return { kind: 'restricted', root: owner.root }
    }
    const tools = await listTools(held.server)
    const latest = Array.from(installs.values()).findLast((job) => job.ownedBy(owner))
    return {
      kind: 'catalog',
      root: owner.root,
      tools,
      latest: latest ? { ...latest.snapshot } : null
    }
  } finally {
    held.release()
  }
}

export async function manageToolInstall(binary: string, owner: Owner, op: ToolInstallOperation) {
  if (op.kind === 'install' && op.expectedRoot !== owner.root) {
    throw new Error('The workspace path changed. Refresh the tool list.')
  }
  let job = installs.get(op.handle)
  if (!job && op.kind === 'install') {
    if (active) {
      throw new Error('Another tool installation is in progress on this host.')
    }
    job = new Installation(owner, op.handle, op.name)
    active = job
    installs.set(op.handle, job)
    void job.run(binary)
  }
  if (!job?.ownedBy(owner) || (op.kind === 'install' && job.snapshot.name !== op.name)) {
    throw new Error('Tool installation is unavailable in this workspace.')
  }
  if (op.kind === 'cancel') {
    await job.cancel()
  }
  return { ...job.snapshot }
}
