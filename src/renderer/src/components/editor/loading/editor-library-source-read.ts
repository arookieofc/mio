import type { OpenFile } from '@/store/slices/editor/types/open-file'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { translate } from '@/i18n/i18n'
import { parseOpenIdeaLibraryPath } from '../../../../../shared/editor/openidea-library-path'
import type { OpenIdeaLibrarySourceResult } from '../../../../../shared/rpc-contract/editor/openidea-library-source'
import type { FileContent } from './editor-panel-content-types'

export async function readEditorLibrarySource(
  file?: Pick<OpenFile, 'filePath' | 'worktreeId' | 'runtimeEnvironmentId' | 'readOnly'>,
  signal?: AbortSignal
): Promise<FileContent> {
  const unavailable = (): FileContent => ({
    content: '',
    isBinary: false,
    loadError: translate(
      'ideLibrarySource.unavailable',
      'This library source is unavailable. Go to its definition again from a project file.'
    )
  })
  const source = file && parseOpenIdeaLibraryPath(file.filePath)
  if (!file?.readOnly || !source) {
    return unavailable()
  }
  const environmentId = file.runtimeEnvironmentId
  const matchesPairing = () =>
    environmentId
      ? source.pairingRevision !== undefined &&
        source.pairingRevision === getRuntimeEnvironmentRevision(environmentId)
      : source.pairingRevision === undefined
  if (!matchesPairing()) {
    return unavailable()
  }
  const result = await callRuntimeRpc<OpenIdeaLibrarySourceResult>(
    environmentId ? { kind: 'environment', environmentId } : { kind: 'local' },
    'editor.librarySource',
    { worktree: toRuntimeWorktreeSelector(file.worktreeId), handle: source.handle },
    { expectedEnvironmentPairingRevision: source.pairingRevision, wake: false, signal }
  ).catch(() => null)
  return matchesPairing() && result?.kind === 'source'
    ? { content: result.text, isBinary: false, readOnly: true }
    : unavailable()
}
