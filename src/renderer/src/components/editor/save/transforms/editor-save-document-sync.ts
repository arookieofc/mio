type Synchronize = (text: string) => Promise<boolean>
const documentsByFile = new Map<string, Set<Synchronize>>()

export function registerEditorSaveDocumentSync(fileId: string, synchronize: Synchronize) {
  const documents = documentsByFile.get(fileId) ?? new Set()
  documents.add(synchronize)
  documentsByFile.set(fileId, documents)
  return () => {
    documents.delete(synchronize)
    if (!documents.size) {
      documentsByFile.delete(fileId)
    }
  }
}

export async function synchronizeEditorSaveDocument(fileIds: readonly string[], text: string) {
  for (const fileId of fileIds) {
    for (const synchronize of documentsByFile.get(fileId) ?? []) {
      if (await synchronize(text).catch(() => false)) {
        return
      }
    }
  }
}
