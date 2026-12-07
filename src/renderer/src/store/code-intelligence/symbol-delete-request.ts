export type SymbolDeleteUsage = {
  relativePath: string
  line: number
  column: number
}

export type SymbolDeletePreview = {
  name: string
  relativePath: string
  text: string
  fromLine: number
  toLine: number
  usages: SymbolDeleteUsage[]
  incomplete: boolean
  openUsage: (usage: SymbolDeleteUsage) => void
  apply: (signal: AbortSignal) => Promise<void>
}

export type SymbolDeleteRequest = {
  viewId: string
  load: (signal: AbortSignal) => Promise<SymbolDeletePreview>
  restoreFocus: () => void
}
