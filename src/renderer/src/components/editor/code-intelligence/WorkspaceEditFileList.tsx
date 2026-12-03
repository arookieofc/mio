import { useTranslate } from '@/i18n/use-translate'
import type { OpenIdeaRenameFile } from '../../../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'

function positionLabel(pos: OpenIdeaPosition) {
  return `${pos.line + 1}:${pos.col + 1}`
}

export function WorkspaceEditFileList({ files }: { files: OpenIdeaRenameFile[] }) {
  const t = useTranslate()
  return (
    <ul className="scrollbar-sleek max-h-48 overflow-y-auto border-t border-border pt-1 text-xs">
      {files.map((file) => (
        <li key={file.path}>
          <details>
            <summary className="cursor-pointer break-all px-1 py-1">
              {file.path} ({file.edits.length})
            </summary>
            <ul className="space-y-1 pl-4">
              {file.edits.map((edit) => {
                const from = positionLabel(edit.range.start)
                const to = positionLabel(edit.range.end)
                const whitespace = /^\r?\n$/.test(edit.new_text)
                return (
                  <li key={JSON.stringify([edit.range, edit.new_text])} className="min-w-0">
                    <span className="font-mono text-muted-foreground">
                      {from === to ? from : `${from}–${to}`}
                    </span>
                    {edit.new_text && !whitespace ? (
                      <pre className="whitespace-pre-wrap break-words rounded bg-muted px-2 py-1 font-mono text-xs">
                        {edit.new_text}
                      </pre>
                    ) : (
                      <span className="ml-2 text-muted-foreground">
                        {whitespace
                          ? t('ideFix.lineBreak', 'Line break')
                          : t('ideFix.deleteText', 'Delete text')}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  )
}
