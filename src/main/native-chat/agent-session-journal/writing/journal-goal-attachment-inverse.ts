export type JournalGoalAttachmentSnapshot = {
  uploads: [string, string[]][]
  goals: [string, string[]][]
}

/** Losing this live proof revokes permission to retract a durable claim. */
export class JournalGoalAttachmentInverse {
  private readonly uploads = new Map<string, Set<string>>()
  private readonly goals = new Map<string, ReadonlySet<string>>()

  /** The SQL writer works on a copy; the host adopts the copy's state after the command commits. */
  snapshot(): JournalGoalAttachmentSnapshot {
    return {
      uploads: [...this.uploads].map(([id, goals]) => [id, [...goals]]),
      goals: [...this.goals].map(([goal, ids]) => [goal, [...ids]])
    }
  }

  adopt(snapshot: JournalGoalAttachmentSnapshot): void {
    this.uploads.clear()
    this.goals.clear()
    for (const [id, goals] of snapshot.uploads) {
      this.uploads.set(id, new Set(goals))
    }
    for (const [goal, ids] of snapshot.goals) {
      this.goals.set(goal, new Set(ids))
    }
  }

  isLive(goalId: string): boolean {
    return this.goals.has(goalId)
  }

  acquired(referenced: ReadonlySet<string>, inserted: readonly string[], goalId?: string): void {
    if (!goalId) {
      for (const id of referenced) {
        this.uploads.delete(id)
      }
      return
    }
    this.goals.set(goalId, referenced)
    for (const id of inserted) {
      this.uploads.set(id, new Set())
    }
    for (const id of referenced) {
      this.uploads.get(id)?.add(goalId)
    }
  }

  keep(goalId: string): void {
    for (const id of this.goals.get(goalId) ?? []) {
      this.uploads.delete(id)
    }
    this.goals.delete(goalId)
  }

  withdrawUploadIds(goalId: string): { releasedUploads: string[]; commit: () => void } {
    const next = new Map<string, Set<string>>()
    const releasedUploads: string[] = []
    for (const id of this.goals.get(goalId) ?? []) {
      const live = this.uploads.get(id)
      if (!live?.has(goalId)) {
        continue
      }
      const remaining = new Set(live)
      remaining.delete(goalId)
      next.set(id, remaining)
      if (remaining.size === 0) {
        releasedUploads.push(id)
      }
    }
    return {
      releasedUploads,
      commit: () => {
        for (const [id, remaining] of next) {
          if (remaining.size) {
            this.uploads.set(id, remaining)
          } else {
            this.uploads.delete(id)
          }
        }
        this.goals.delete(goalId)
      }
    }
  }
}
