const PREFIX = 'mio-library://'
const PATH = /^mio-library:\/\/(local|\d+)\/([a-f0-9-]{36})\/([^/\\]+)$/i

export function isOpenIdeaLibraryPath(path: string): boolean {
  return path.startsWith(PREFIX)
}

export function parseOpenIdeaLibraryPath(path: string) {
  const match = PATH.exec(path)
  return match
    ? {
        pairingRevision: match[1] === 'local' ? undefined : Number(match[1]),
        handle: match[2],
        title: match[3]
      }
    : null
}

export function sanitizeOpenIdeaLibraryTitle(title: string): string {
  // oxlint-disable-next-line no-control-regex -- disallow path separators and control characters in tab titles.
  return title.replace(/[\\/\x00-\x1f\x7f]/g, '_').slice(0, 160)
}

export function openIdeaLibraryPath(handle: string, title: string, pairingRevision?: number) {
  return `${PREFIX}${pairingRevision ?? 'local'}/${handle}/${sanitizeOpenIdeaLibraryTitle(title)}`
}
