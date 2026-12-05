import type { PreloadApi } from '../../../../shared/desktop-api/api-types'
import type {
  DocPreviewCacheFileRequest,
  DocPreviewGrantRequest,
  DocPreviewResourceRequest
} from '../../../../shared/desktop-api/api/document-preview/doc-preview-api'
import type { DocPreviewFailure } from '../../../../shared/document-preview/doc-preview-scheme'
import { noopUnsubscribe } from './web-storage'
import { invokeNative, isTauriNativeHost, listenNative } from '../tauri-native-host'

/** Desktop compatibility APIs, with Tauri-native implementations where available. */
export function createWebDocPreviewApi(): NonNullable<PreloadApi['docPreview']> {
  if (isTauriNativeHost()) {
    return {
      mintGrant: (request: DocPreviewGrantRequest) =>
        invokeNative<{ grantId: string; url: string }>('poc_doc_preview_mint_grant', {
          request
        }),
      revokeGrant: (grantId: string) =>
        invokeNative<boolean>('poc_doc_preview_revoke_grant', { grantId }),
      authorizeDirectory: (grantId: string, relativePath: string) =>
        invokeNative<boolean>('poc_doc_preview_authorize_directory', {
          grantId,
          relativePath
        }),
      cacheFile: (request: DocPreviewCacheFileRequest) =>
        invokeNative<boolean>('poc_doc_preview_cache_file', { request }),
      onExternalLink: (callback) =>
        listenNative<{ browserPageId: string; url: string }>(
          'doc-preview:external-link',
          ({ url }) => callback({ url })
        ),
      onLoadFailure: (callback) =>
        listenNative<DocPreviewFailure>('doc-preview:load-failure', callback),
      onResourceRequested: (callback: (payload: DocPreviewResourceRequest) => void) =>
        listenNative<DocPreviewResourceRequest>('doc-preview:resource-requested', callback)
    }
  }
  return {
    mintGrant: async () => {
      throw new Error('Document previews are unavailable in the Tauri client.')
    },
    revokeGrant: () => Promise.resolve(false),
    authorizeDirectory: () => Promise.resolve(false),
    cacheFile: () => Promise.resolve(false),
    onExternalLink: () => noopUnsubscribe,
    onLoadFailure: (_callback: (payload: DocPreviewFailure) => void) => noopUnsubscribe,
    onResourceRequested: (_callback: (payload: DocPreviewResourceRequest) => void) =>
      noopUnsubscribe
  }
}
