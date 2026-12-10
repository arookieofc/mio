// Inline OpenCode auth captured for managed launches: bounded baselines keyed by reference,
// so copies of one overlay restore only for the selections this service made.
import { randomUUID } from 'node:crypto'

const MAX_INLINE_AUTH_BASELINES = 64
const MAX_INLINE_AUTH_BYTES = 64 * 1024

type InlineAuthBaseline = { value: string; selections: Set<string> }

export class ManagedDataAccountInlineAuthBaselines {
  private readonly baselines = new Map<string, InlineAuthBaseline>()

  /** The reference a launch environment carries for `value`, bounded per baseline and overall. */
  admit(value: string, selection: string): string {
    if (Buffer.byteLength(value, 'utf8') > MAX_INLINE_AUTH_BYTES) {
      throw new Error('Inline authentication exceeds the managed launch limit.')
    }
    const existing = [...this.baselines].find(([, entry]) => entry.value === value)
    if (existing) {
      const [id, entry] = existing
      if (!entry.selections.has(selection) && entry.selections.size >= MAX_INLINE_AUTH_BASELINES) {
        throw new Error('Managed inline authentication context limit reached.')
      }
      entry.selections.add(selection)
      return id
    }
    if (this.baselines.size >= MAX_INLINE_AUTH_BASELINES) {
      throw new Error('Managed inline authentication baseline limit reached.')
    }
    const reference = randomUUID()
    this.baselines.set(reference, { value, selections: new Set([selection]) })
    return reference
  }

  /** The baseline's inline auth for one selection; undefined when another service owns it. */
  read(reference: string, selection: string): string | undefined {
    const baseline = this.baselines.get(reference)
    return baseline?.selections.has(selection) ? baseline.value : undefined
  }

  clear(): void {
    this.baselines.clear()
  }
}
