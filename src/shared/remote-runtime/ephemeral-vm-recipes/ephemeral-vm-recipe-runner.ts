import type { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import type { MioVmRecipe } from '../../workspace-setup/mio-yaml-hook-types'
import { parseEphemeralVmRecipeResult, type EphemeralVmRecipeResult } from './ephemeral-vm-recipes'
import { getEphemeralVmRecipeCheckoutModeFailure } from './ephemeral-vm-recipe-checkout-mode'
import { pickEphemeralVmFailureCode, type EphemeralVmFailure } from './ephemeral-vm-failure-copy'
import { getEphemeralVmRecipeTimeoutSeconds } from './ephemeral-vm-recipe-timeouts'
import { getRecipeStepFailure, runRecipeStep } from './ephemeral-vm-recipe-step'
import { getEphemeralVmRecipeDestroyFailure } from './ephemeral-vm-recipe-destroy-result'
import { buildEphemeralVmRecipeCleanupPayload } from './ephemeral-vm-recipe-lifecycle-payload'

export type EphemeralVmRecipeContext = {
  instanceId?: string
  recipeId: string
  projectId?: string
  workspaceId?: string
  workspaceName?: string
  repoPath: string
  repoUrl?: string
  branch?: string
  ref?: string
  expectedRefHead?: string
  mioVersion?: string
}

export type EphemeralVmRecipeStartArgs = {
  recipe: MioVmRecipe
  repoPath: string
  context?: Partial<Omit<EphemeralVmRecipeContext, 'recipeId' | 'repoPath'>>
  env?: NodeJS.ProcessEnv
  maxCaptureBytes?: number
  signal?: AbortSignal
  /** Called once the create process has actually started. */
  onSpawn?: () => void
  onStdout?: (chunk: string) => void
  onStderr?: (chunk: string) => void
  spawnCommand?: typeof spawn
}

export type EphemeralVmRecipeStartSuccess = {
  ok: true
  context: EphemeralVmRecipeContext
  result: EphemeralVmRecipeResult
  stdout: string
  stderr: string
}

export type EphemeralVmRecipeStartFailure = {
  ok: false
  context: EphemeralVmRecipeContext
  stdout: string
  stderr: string
  exitCode: number | null
  signal: NodeJS.Signals | null
  recipeResult?: EphemeralVmRecipeResult
} & EphemeralVmFailure

export type EphemeralVmRecipeStartResult =
  | EphemeralVmRecipeStartSuccess
  | EphemeralVmRecipeStartFailure

export type EphemeralVmRecipeCleanupArgs = {
  recipe: MioVmRecipe
  repoPath: string
  context: EphemeralVmRecipeContext
  recipeResult?: EphemeralVmRecipeResult
  env?: NodeJS.ProcessEnv
  maxCaptureBytes?: number
  signal?: AbortSignal
  onStdout?: (chunk: string) => void
  onStderr?: (chunk: string) => void
  spawnCommand?: typeof spawn
}

export type EphemeralVmRecipeCleanupResult = {
  ok: boolean
  skipped: boolean
  stdout: string
  stderr: string
  exitCode: number | null
  signal: NodeJS.Signals | null
} & Partial<EphemeralVmFailure>

export async function runEphemeralVmRecipeStart(
  args: EphemeralVmRecipeStartArgs
): Promise<EphemeralVmRecipeStartResult> {
  await validateRepoPath(args.repoPath)
  const context = buildRecipeContext(args.recipe, args.repoPath, args.context)
  const processResult = await runRecipeStep(args, 'create', args.recipe.create, context)

  const stepFailure = getRecipeStepFailure(args.recipe, 'create', processResult)
  if (stepFailure) {
    return { ok: false, context, ...stepFailure, ...processResult }
  }

  const parsed = parseEphemeralVmRecipeResult(processResult.stdout)
  if (!parsed.ok) {
    return {
      ok: false,
      context,
      error: parsed.error,
      ...pickEphemeralVmFailureCode(parsed),
      ...processResult
    }
  }
  const checkoutModeFailure = getEphemeralVmRecipeCheckoutModeFailure(args.recipe, parsed.result)
  if (checkoutModeFailure) {
    return {
      ok: false,
      context,
      ...checkoutModeFailure,
      recipeResult: parsed.result,
      ...processResult
    }
  }

  return {
    ok: true,
    context,
    result: parsed.result,
    stdout: processResult.stdout,
    stderr: processResult.stderr
  }
}

export async function runEphemeralVmRecipeCleanup(
  args: EphemeralVmRecipeCleanupArgs
): Promise<EphemeralVmRecipeCleanupResult> {
  await validateRepoPath(args.repoPath)
  if (args.recipe.destroyDisabled || !args.recipe.destroy) {
    return { ok: true, skipped: true, stdout: '', stderr: '', exitCode: null, signal: null }
  }

  const payload = buildEphemeralVmRecipeCleanupPayload(args)
  const processResult = await runRecipeStep(
    args,
    'destroy',
    args.recipe.destroy,
    args.context,
    `${JSON.stringify(payload)}\n`
  )

  const failure = getEphemeralVmRecipeDestroyFailure(
    processResult,
    getEphemeralVmRecipeTimeoutSeconds(args.recipe, 'destroy') ?? 0
  )
  if (failure) {
    return failure
  }

  return { ok: true, skipped: false, ...processResult }
}

function buildRecipeContext(
  recipe: MioVmRecipe,
  repoPath: string,
  context: EphemeralVmRecipeStartArgs['context'] = {}
): EphemeralVmRecipeContext {
  return {
    ...context,
    instanceId: context.instanceId ?? `mio-${randomUUID()}`,
    recipeId: recipe.id,
    repoPath
  }
}

async function validateRepoPath(repoPath: string): Promise<void> {
  const info = await stat(repoPath)
  if (!info.isDirectory()) {
    throw new Error(`Recipe repo path is not a directory: ${repoPath}`)
  }
}
