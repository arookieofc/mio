import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import type { RelayAdmission } from './bot-tool-relay-admission'
import { readBody, RelayRefusal } from './bot-tool-relay-requests'

type SshToolHandler = (body: Buffer, signal: AbortSignal) => Promise<unknown>

export class SshToolRelay {
  private readonly sessions = new BoundedMap<string, SshToolHandler>({ maxEntries: 1000 })
  constructor(
    private readonly listen: () => Promise<number>,
    private readonly admission: RelayAdmission
  ) {}

  async grant(handle: SshToolHandler) {
    const port = await this.listen()
    const token = randomBytes(32).toString('hex')
    this.sessions.set(token, handle)
    return { url: `http://127.0.0.1:${port}/ssh`, token }
  }

  clear() {
    this.sessions.clear()
  }

  async handle(req: IncomingMessage, res: ServerResponse) {
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization ?? '')?.[1]
    const handle = token && this.sessions.get(token)
    if (!handle) {
      throw new RelayRefusal(401, 'Invalid SSH session.')
    }
    if (req.method !== 'POST') {
      throw new RelayRefusal(405, 'Method not allowed.')
    }
    const call = this.admission.admit('ssh', 'POST', 'ssh', false, false)
    if (!call) {
      throw new RelayRefusal(429, 'Too many SSH calls.')
    }
    try {
      res.on('close', () => {
        if (!res.writableFinished) {
          call.abort.abort()
        }
      })
      const result = await handle(await readBody(req), call.abort.signal)
      res.writeHead(result === undefined ? 202 : 200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(result))
    } finally {
      this.admission.release(call)
    }
  }
}
