// Fence raw sendRequest access/selectors and raw-port imports per file.
// Counts are ceilings that only shrink; the boundary test rejects new, missing or increased entries.
// Owners implement or route the port; migrate pending callers only after recording their existing behavior.
export type UnvalidatedRpcRequestPortEntry = {
  readonly file: string
  readonly references: number
}
