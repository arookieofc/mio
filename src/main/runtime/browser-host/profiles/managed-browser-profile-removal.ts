import type { ManagedBrowserProfileOwner } from '../../../../shared/browser/profiles/browser-profile-scope'

type ManagedBrowserProfileDeleter = (owner: ManagedBrowserProfileOwner) => unknown

let deleteProfile: ManagedBrowserProfileDeleter | null = null

export function deleteRemovedOwnerBrowserProfile(owner: ManagedBrowserProfileOwner): void {
  deleteProfile?.(owner)
}
