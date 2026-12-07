import { useTranslate } from '@/i18n/use-translate'
import type {
  OpenIdeaRenameFile,
  OpenIdeaWorkspaceEditStep
} from '../../../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'

function positionLabel(pos: OpenIdeaPosition) {
  return `${pos.line + 1}:${pos.col + 1}`
}

function WorkspaceEditText({
  file,
  originals
}: {
  file: OpenIdeaRenameFile
  originals?: string[]
}) {
  const t = useTranslate()
  return (
    <details>
      <summary className="cursor-pointer break-all px-1 py-1">
        {file.path} ({file.edits.length})
      </summary>
      <ul className="space-y-1 pl-4">
        {file.edits.map((edit, index) => {
          const from = positionLabel(edit.range.start)
          const to = positionLabel(edit.range.end)
          const whitespace = /^\r?\n$/.test(edit.new_text)
          const original = originals?.[index]
          return (
            <li key={JSON.stringify([edit.range, edit.new_text])} className="min-w-0">
              <span className="font-mono text-muted-foreground">
                {from === to ? from : `${from}–${to}`}
              </span>
              {original && (
                <pre className="whitespace-pre-wrap break-words rounded bg-muted px-2 py-1 font-mono text-xs text-chat-diff-removed">
                  <del>{original}</del>
                </pre>
              )}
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
  )
}

export function WorkspaceEditFileList({
  files,
  steps,
  originals
}: {
  files: OpenIdeaRenameFile[]
  steps?: OpenIdeaWorkspaceEditStep[]
  originals?: Record<string, string[]>
}) {
  const t = useTranslate()
  const entries = steps ?? files.map((file) => ({ id: file.path, kind: 'edit' as const, file }))
  return (
    <ul className="scrollbar-sleek max-h-48 overflow-y-auto border-t border-border pt-1 text-xs">
      {entries.map((step) => {
        if (step.kind === 'edit') {
          return (
            <li key={step.id}>
              <WorkspaceEditText file={step.file} originals={originals?.[step.file.path]} />
            </li>
          )
        }
        const label =
          step.kind === 'rename'
            ? step.directory
              ? t('ideFix.moveFolder', 'Move folder {{from}} to {{to}}', {
                  from: step.from,
                  to: step.to
                })
              : t('ideFix.moveFile', 'Move {{from}} to {{to}}', { from: step.from, to: step.to })
            : step.kind === 'create'
              ? step.directory
                ? t('ideFix.createFolder', 'Create folder {{path}}', { path: step.path })
                : t('ideFix.createFile', 'Create {{path}}', { path: step.path })
              : step.directory
                ? step.recursive
                  ? t('ideFix.deleteFolderContents', 'Delete folder {{path}} and its contents', {
                      path: step.path
                    })
                  : t('ideFix.deleteFolder', 'Delete folder {{path}}', { path: step.path })
                : t('ideFix.deleteFile', 'Delete {{path}}', { path: step.path })
        return (
          <li key={step.id} className="break-all px-1 py-1 font-medium">
            {label}
          </li>
        )
      })}
    </ul>
  )
}
