// The Mio profile this miod opened at startup, which it serves for the process's life.

let served: string | null = null

export function recordMiodServedProfile(profileId: string): void {
  served = profileId
}

/** Null before a profile opens: nothing is served yet. */
export function miodServedProfileId(): string | null {
  return served
}
