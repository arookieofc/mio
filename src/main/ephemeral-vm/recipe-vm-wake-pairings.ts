/** The pairing revision a recipe VM wake left its server on. A request that waited for a wake is
 *  held to exactly that pairing, not to whatever is current after it. */
export type RecipeVmWake = { readonly pairingRevision: number }

const wakes = new Map<string, RecipeVmWake>()

export function latestRecipeVmWake(environmentId: string): RecipeVmWake | undefined {
  return wakes.get(environmentId)
}
