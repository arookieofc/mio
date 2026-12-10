import { useState } from 'react'
import type { ProviderAccountRuntimeView } from '../../provider-accounts/provider-account-visibility'
import type {
  AccountRenameSelection,
  AccountsPaneSectionModel,
  RenameAccountTarget
} from './accounts-pane-types'
import { renamingAccountKey } from './account-rename-runner'

export function useAccountRowRenameSelection(
  ownerKey: string,
  { runtime, wslDistro }: ProviderAccountRuntimeView
) {
  const renameScopeKey = JSON.stringify([ownerKey, runtime, wslDistro])
  const [renameSelection, setRenameSelection] = useState<AccountRenameSelection | null>(null)
  if (renameSelection && renameSelection.scopeKey !== renameScopeKey) {
    setRenameSelection(null)
  }
  return { renameScopeKey, renameSelection, setRenameSelection }
}

export function accountRowRename(model: AccountsPaneSectionModel, target: RenameAccountTarget) {
  const {
    renameScopeKey,
    renameSelection,
    setRenameSelection,
    renameAccount,
    renamingAccountKeys
  } = model
  const editing =
    renameSelection?.scopeKey === renameScopeKey &&
    renameSelection.provider === target.provider &&
    renameSelection.id === target.id
  const cancel = (): void => {
    setRenameSelection((current) => (current === renameSelection ? null : current))
  }
  return {
    editing,
    pending: renamingAccountKeys.has(renamingAccountKey(target)),
    start: () => setRenameSelection({ ...target, scopeKey: renameScopeKey }),
    cancel,
    save: (displayName: string) => {
      cancel()
      void renameAccount(target, displayName)
    }
  }
}
