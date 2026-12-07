let wakeListener: (() => void) | null = null

export function wakeFolderRepoGitUpgradeWatch(): void {
  wakeListener?.()
}
