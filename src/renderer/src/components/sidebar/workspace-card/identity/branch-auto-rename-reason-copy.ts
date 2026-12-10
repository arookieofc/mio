import type { Translate } from '@/i18n/use-translate'
import type { BranchAutoRenameOutcome } from '../../../../../../shared/worktree/branch-auto-rename-attempt'

type BranchAutoRenameReason =
  | Extract<BranchAutoRenameOutcome, { reason: string }>['reason']
  | 'nothing-yet'

const REASON_COPY: Record<BranchAutoRenameReason, string> = {
  'nothing-yet': 'No changes to name this branch from yet.',
  'branch-changed': 'The branch changed while Mio was naming it.',
  'project-moving': 'A project move is in progress.',
  'history-unreadable': "Mio couldn't read this workspace's history. Try again.",
  interrupted: "Mio couldn't finish naming the branch. Try again.",
  'branch-pushed': 'The branch was pushed, so Mio kept its name.',
  'branch-renamed': 'The branch was renamed, so Mio kept its name.',
  'name-chosen': 'This branch name was chosen by hand, so Mio kept it.',
  'setting-off': 'Branch auto-naming is off in Settings.',
  'no-distinct-name': 'The generated name matched the current one.',
  'first-message-unavailable': "Mio couldn't find this workspace's first message.",
  'already-named': 'This workspace was already renamed.',
  unavailable: "Mio can't name this branch anymore."
}

/** One plain sentence replacing the error details; null keeps the persisted error. */
export function branchAutoRenameReasonText(
  outcome: BranchAutoRenameOutcome | null,
  t: Translate
): string | null {
  if (!outcome || outcome.kind === 'renamed' || outcome.kind === 'failed') {
    return null
  }
  const reason = outcome.kind === 'nothing-yet' ? outcome.kind : outcome.reason
  const key = reason.replace(/(^|-)([a-z])/g, (_match, _separator, letter: string) =>
    letter.toUpperCase()
  )
  return t(`auto.components.sidebar.AutoRenameFailedDialog.reason${key}`, REASON_COPY[reason])
}
