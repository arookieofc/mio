type RetainedEdit = { until: number; handles: ReadonlySet<string> }
const maxRecords = 20

export class OpenIdeaEditHistoryLeases {
  private readonly edits = new Map<string, RetainedEdit>()

  retain(handle: string, drafts: readonly string[], until: number) {
    if (this.edits.has(handle) || until <= Date.now()) {
      return
    }
    this.edits.set(handle, { until, handles: new Set([handle, ...drafts]) })
    if (this.edits.size > maxRecords) {
      this.edits.delete(this.edits.keys().next().value!)
    }
  }

  release(handle: string) {
    this.edits.delete(handle)
  }

  isPinned(handle: string, now: number) {
    for (const edit of this.edits.values()) {
      if (edit.until > now && edit.handles.has(handle)) {
        return true
      }
    }
    return false
  }

  pinned(now: number) {
    const handles = new Set<string>()
    for (const [anchor, edit] of this.edits) {
      if (edit.until <= now) {
        this.edits.delete(anchor)
      } else {
        for (const handle of edit.handles) {
          handles.add(handle)
        }
      }
    }
    return handles
  }

  get expiresAt() {
    return Math.max(0, ...Array.from(this.edits.values(), (edit) => edit.until))
  }
}
