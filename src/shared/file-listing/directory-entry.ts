export type DirEntry = {
  name: string
  isDirectory: boolean
  isSymlink: boolean
  /** Present when modification times were requested and the entry could be statted. */
  modifiedAtMs?: number
}

export type DirectoryReadOptions = { followSymlinks?: boolean; includeModifiedTime?: boolean }
