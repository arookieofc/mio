import type { EphemeralVmRecipeResult } from './ephemeral-vm-recipes'
import type { EphemeralVmRecipeContext } from './ephemeral-vm-recipe-runner'
import type { MioVmRecipe } from '../../workspace-setup/mio-yaml-hook-types'

export type EphemeralVmRecipeLifecycleMode = 'suspend' | 'resume' | 'destroy'

export type EphemeralVmRecipeCleanupPayload = {
  schemaVersion: 1
  mode: EphemeralVmRecipeLifecycleMode
  recipeId: string
  instanceId?: string
  projectId?: string
  workspaceId?: string
  workspaceName?: string
  recipeResult?: EphemeralVmRecipeResult
}

export function buildEphemeralVmRecipeCleanupPayload(args: {
  recipe: Pick<MioVmRecipe, 'id'>
  context: EphemeralVmRecipeContext
  recipeResult?: EphemeralVmRecipeResult
}): EphemeralVmRecipeCleanupPayload {
  return buildEphemeralVmRecipeLifecyclePayload({ ...args, mode: 'destroy' })
}

export function buildEphemeralVmRecipeLifecyclePayload(args: {
  mode: EphemeralVmRecipeLifecycleMode
  recipe: Pick<MioVmRecipe, 'id'>
  context: EphemeralVmRecipeContext
  recipeResult?: EphemeralVmRecipeResult
}): EphemeralVmRecipeCleanupPayload {
  return {
    schemaVersion: 1,
    mode: args.mode,
    recipeId: args.recipe.id,
    instanceId: args.context.instanceId,
    projectId: args.context.projectId,
    workspaceId: args.context.workspaceId,
    workspaceName: args.context.workspaceName,
    ...(args.recipeResult ? { recipeResult: args.recipeResult } : {})
  }
}
