// Where each safety-check flag of a share candidate is, in the Share dialog's words and pages.
import { translate } from '@/i18n/i18n'
import type { BotShareFlag } from '../../../../../shared/bots/bot-package'
import type { BotShareFlagSpot } from '../../../../../shared/bots/bot-share-flag-spots'
import type { BotSharePage } from './bot-share-pages'
import {
  botShareCheckSummary as shareCheckSummary,
  botShareFlagLabel as shareFlagLabel,
  botShareFlagWhere as shareFlagWhere
} from '../../../../../shared/bots/bot-share-flag-copy'

export function botShareFlagLabel(kind: BotShareFlag['kind']): string {
  return shareFlagLabel(kind, translate)
}

/** The safety check's one-line value: a secret first, then warnings, else nothing. */
export function botShareCheckSummary(spots: readonly BotShareFlagSpot[]): string {
  return shareCheckSummary(spots, translate)
}

/** "release-process, line 6": where a flag is, for its row. */
export function botShareFlagWhere(spot: BotShareFlagSpot): string {
  return shareFlagWhere(spot, translate)
}

/** The page that shows a flag's text; null when nothing shows it. */
export function botShareFlagPage(spot: BotShareFlagSpot): BotSharePage | null {
  if (!spot.part) {
    return null
  }
  return {
    kind: 'part',
    part: spot.part,
    title: spot.where,
    ...(spot.part.startsWith('memory:')
      ? { detail: translate('bots.share.memory', 'Memory') }
      : { showNames: spot.part.startsWith('skill:') })
  }
}
