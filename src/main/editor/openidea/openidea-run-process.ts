import type { RunConfig } from './openidea-run-configs'
import type { startOpenIdeaServer } from './openidea-server'
import { describeVitestSourceCommand } from './openidea-vitest-source-runner'

type Server = ReturnType<typeof startOpenIdeaServer>
export type RunOutput = (text: string, kind: 'stdout' | 'stderr' | 'system') => void
type Exit = { type: string; run: number; code: number | null }

export class OpenIdeaRunProcess {
  private id?: number
  private request?: number
  private stopping = false
  constructor(private readonly server: Server) {}

  async start(config: RunConfig, output: RunOutput, running: () => void) {
    const channel = this.server.outputChannel<{
      text: string
      kind: 'stdout' | 'stderr' | 'system'
    }>(({ text, kind }) =>
      output(kind === 'system' ? describeVitestSourceCommand(config.args, text) : text, kind)
    )
    this.request = channel.id
    const end = Promise.withResolvers<{ id: number; code: number | null }>()
    const early = new Map<number, number | null>()
    const events = this.server.onEvent<Exit>(({ event }) => {
      if (event.type !== 'runExited') {
        return
      }
      if (this.id === undefined) {
        early.set(event.run, event.code)
      } else if (event.run === this.id) {
        end.resolve({ id: event.run, code: event.code })
      }
    })
    const closed = this.server.onClose(() =>
      end.reject(new Error('The project runtime disconnected.'))
    )
    try {
      const started = this.server
        .invoke<{ id: number }>(
          'run_start',
          { config, onOutput: { $channel: channel.id }, request: channel.id },
          null
        )
        .then(async ({ id }) => {
          this.id = id
          if (early.has(id)) {
            end.resolve({ id, code: early.get(id) ?? null })
          } else if (this.stopping) {
            await this.stop()
          } else {
            running()
          }
          early.clear()
        })
      const [, result] = await Promise.all([started, end.promise])
      return result
    } finally {
      this.request = undefined
      this.id = undefined
      channel.dispose()
      events.dispose()
      closed.dispose()
    }
  }

  async stop() {
    this.stopping = true
    if (this.id !== undefined) {
      await this.server.invoke('run_stop', { id: this.id })
    } else if (this.request !== undefined) {
      await this.server.invoke('cancel_request', { id: this.request })
    }
  }
}
