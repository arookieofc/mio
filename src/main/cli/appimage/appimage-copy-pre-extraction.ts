// Prepare daemon copies in the background so a disappearing FUSE mount cannot sever them.

/** How long a daemon launch waits for this launch's copy before falling back to the mount. */
export const APPIMAGE_COPY_DAEMON_WAIT_MS = 8_000

let currentCopy: Promise<boolean> | null = null

/** True when this launch's copy finished within `timeoutMs`; false at once when none is running. */
export async function waitForAppImageCopyPreExtraction(
  timeoutMs = APPIMAGE_COPY_DAEMON_WAIT_MS
): Promise<boolean> {
  if (!currentCopy) {
    return false
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs)
    timer.unref?.()
  })
  try {
    return await Promise.race([currentCopy, timedOut])
  } finally {
    clearTimeout(timer)
  }
}
