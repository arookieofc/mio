import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { AutomationPipelineSchema } from '../../shared/automations/automation-pipeline'
import { getOptionalStringFlag } from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'

export async function readAutomationPipeline(
  flags: Map<string, string | boolean>,
  cwd: string,
  editing: boolean
) {
  const file = getOptionalStringFlag(flags, 'pipeline-file')
  if (file === undefined) {
    return undefined
  }
  if (editing && file === 'none') {
    return null
  }
  try {
    const contents = await readFile(resolve(cwd, file), 'utf8')
    return AutomationPipelineSchema.parse(JSON.parse(contents))
  } catch (error) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Could not read pipeline ${file}: ${String(error)}`
    )
  }
}
