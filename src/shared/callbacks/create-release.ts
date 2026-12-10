export function createRelease(release: () => void): () => void {
  let released = false
  return () => {
    if (released) {
      return
    }
    released = true
    release()
  }
}
