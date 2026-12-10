import { createHash } from 'node:crypto'
import type { ProjectRunConfig } from '../../../shared/rpc-contract/editor/openidea-run'
import type { startOpenIdeaServer } from './openidea-server'

export type RunConfig = {
  id: string
  name: string
  isTest: boolean
  args: string[]
  cwd?: string | null
  env?: Record<string, string>
} & Record<string, unknown>
export async function loadRunConfigs(server: ReturnType<typeof startOpenIdeaServer>) {
  const configs = await server.invoke<RunConfig[]>('run_configs', {})
  return configs.map((config) => {
    const summary: ProjectRunConfig = {
      id: config.id,
      name: config.name,
      isTest: config.isTest,
      revision: createHash('sha256').update(JSON.stringify(config)).digest('hex')
    }
    return { config, summary }
  })
}
