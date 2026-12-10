import '../recovery/profile-state-section-labels'
export type ProfileStateDialogTranslate = (
  key: string,
  fallback: string,
  options?: Record<string, string>
) => string

// Logs keep English; dialogs pass translateMain.
const english: ProfileStateDialogTranslate = (_key, fallback, options) =>
  fallback.replace(/\{\{(\w+)\}\}/g, (slot, name: string) =>
    options && Object.hasOwn(options, name) ? options[name] : slot
  )

/** Shared by the error's English message and the localized startup dialog. */
export function profileStatePublicationFailureText(
  directory: string,
  translate: ProfileStateDialogTranslate = english
): string {
  return [
    translate(
      'profileState.startupFailure.publicationUnavailable',
      'Mio could not safely publish profile state in {{directory}}.',
      { directory }
    ),
    translate(
      'profileState.startupFailure.publicationNeedsHardLinks',
      'This location must support hard links, and Mio needs permission to create them.'
    ),
    translate(
      'profileState.startupFailure.publicationMoveData',
      'Close Mio and miod before checking folder permissions or moving the complete Mio data directory to a writable local filesystem that supports hard links, such as APFS, NTFS, or ext4.'
    ),
    translate(
      'profileState.startupFailure.publicationKeepFiles',
      'Keep the original directory and all recovery files.'
    )
  ].join('\n')
}
