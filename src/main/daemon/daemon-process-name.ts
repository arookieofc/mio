import { writeFile } from 'node:fs/promises'

export function setDaemonProcessName(): void {
  if (process.platform !== 'linux') {
    return
  }
  // process.title overwrites argv, which daemon adoption and recovery use as identity evidence.
  void writeFile('/proc/self/comm', 'mio-agents').catch(() => {
    // Naming must not prevent terminals starting when procfs is unavailable or read-only.
  })
}
