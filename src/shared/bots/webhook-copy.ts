import type { TOptions } from 'i18next'
import { botResultsPlace, type AutomationBotResultsTo } from '../automation-bot-target'
import type { WebhookAdapterId } from '../connector-webhook-contract'
import type { WebhookCallRow } from '../rpc-contract/webhooks-params'
import { webhookAdapterGeneratesSecret, webhookAdapterName } from './webhook-card-view'

type WebhookCopyTranslate = (key: string, fallback: string, options?: TOptions) => string

export function webhookResultsTo(
  resultsTo: AutomationBotResultsTo,
  t: WebhookCopyTranslate
): string {
  if (resultsTo === 'chat') {
    return t('bots.webhooks.resultsToChat', 'results to Chat')
  }
  if (resultsTo === 'thread') {
    return t('bots.webhooks.resultsToThread', "results to the event's thread")
  }
  if (resultsTo === 'none') {
    return t('bots.webhooks.resultsNowhere', 'results not sent')
  }
  return t('bots.webhooks.resultsToPlace', 'results to {{place}}', {
    place: botResultsPlace(resultsTo)
  })
}

export function webhookChecks(adapter: WebhookAdapterId | null, t: WebhookCopyTranslate): string {
  if (!adapter) {
    return t('bots.webhooks.checks.key', 'The key in the URL or header')
  }
  const sender = { sender: webhookAdapterName(adapter) }
  return webhookAdapterGeneratesSecret(adapter)
    ? t('bots.webhooks.checks.generated', '{{sender}} signature, with its signing secret', sender)
    : t('bots.webhooks.checks.pasted', '{{sender}} signature, with your {{sender}} secret', sender)
}

export function webhookHostLine(
  host: string,
  botName: string,
  t: WebhookCopyTranslate
): string | null {
  if (host === 'offline' || host === 'host_offline') {
    return t('bots.webhooks.hostOffline', '{{bot}}’s computer is offline', { bot: botName })
  }
  if (host === 'host_needs_update') {
    return t(
      'bots.webhooks.hostNeedsUpdate',
      'Your Mio needs an update before {{bot}} can do this.',
      { bot: botName }
    )
  }
  return null
}

function runLine(
  runNumber: number | undefined,
  resultsTo: AutomationBotResultsTo,
  t: WebhookCopyTranslate
): string | null {
  if (runNumber === undefined) {
    return null
  }
  if (resultsTo === 'none' || resultsTo === 'thread') {
    return t('bots.webhooks.calls.run', 'run #{{number}}', { number: runNumber })
  }
  const place =
    resultsTo === 'chat' ? t('bots.webhooks.calls.chat', 'Chat') : botResultsPlace(resultsTo)
  return t('bots.webhooks.calls.runIn', 'run #{{number}} in {{place}}', {
    number: runNumber,
    place
  })
}

/** One Recent calls line: what happened, then why. */
export function webhookCallLine(
  row: WebhookCallRow,
  botName: string,
  resultsTo: AutomationBotResultsTo,
  t: WebhookCopyTranslate
): { label: string; detail: string } {
  if (row.kind !== 'call') {
    const count = { count: row.count }
    switch (row.kind) {
      case 'refused':
        return {
          label: t('bots.webhooks.calls.refused', 'Refused ×{{count}}', count),
          detail: t('bots.webhooks.calls.refusedDetail', 'wrong key or signature · nothing kept')
        }
      case 'over_budget':
        return {
          label: t('bots.webhooks.calls.overBudget', 'Over budget ×{{count}}', count),
          detail: t('bots.webhooks.calls.overBudgetDetail', 'too many calls · nothing kept')
        }
      case 'duplicate':
        return {
          label: t('bots.webhooks.calls.duplicate', 'Duplicate ×{{count}}', count),
          detail: t('bots.webhooks.calls.duplicateDetail', 'already received')
        }
    }
  }
  const sample = row.sample ? t('bots.webhooks.calls.sample', 'sample') : null
  const join = (...parts: (string | null | undefined)[]): string =>
    parts.filter((part): part is string => Boolean(part)).join(' · ')
  const bot = { bot: botName }
  switch (row.state) {
    case 'queued':
      return {
        label: t('bots.webhooks.calls.queued', 'Queued'),
        detail: join(
          t('bots.webhooks.calls.queuedDetail', 'waiting for {{bot}}’s computer', bot),
          sample
        )
      }
    case 'delivered':
      return {
        label: t('bots.webhooks.calls.delivered', 'Delivered'),
        detail: join(t('bots.webhooks.calls.deliveredDetail', 'on {{bot}}’s computer', bot), sample)
      }
    case 'ignored':
      return {
        label: t('bots.webhooks.calls.ignored', 'Ignored'),
        detail: join(t('bots.webhooks.calls.ignoredDetail', 'didn’t match Only when'), sample)
      }
    case 'paused':
      return {
        label: t('bots.webhooks.calls.paused', 'Paused'),
        detail: join(t('bots.webhooks.calls.pausedDetail', 'nothing started'), sample)
      }
    case 'cancelled':
      return {
        label: t('bots.webhooks.calls.cancelled', 'Cancelled'),
        detail: join(
          t('bots.webhooks.calls.cancelledDetail', 'paused, rotated or deleted first'),
          sample
        )
      }
    case 'waiting_capacity':
      return {
        label: t('bots.webhooks.calls.waiting', 'Waiting'),
        detail: join(t('bots.webhooks.calls.waitingDetail', 'for the hourly run limit'), sample)
      }
    case 'started':
      return {
        label: t('bots.webhooks.calls.started', 'Started'),
        detail: join(runLine(row.runNumber, resultsTo, t), sample)
      }
    case 'folded':
      return {
        label: t('bots.webhooks.calls.folded', 'Folded'),
        detail: join(t('bots.webhooks.calls.foldedDetail', 'counted, not shown to the run'), sample)
      }
    case 'refused':
      return {
        label: t('bots.webhooks.calls.refusedOne', 'Refused'),
        detail: join(row.reason, sample)
      }
    case 'missed':
      return {
        label: t('bots.webhooks.calls.missed', 'Skipped'),
        detail: join(
          t('bots.webhooks.calls.missedDetail', 'past the automation’s missed-run grace'),
          sample
        )
      }
    case 'unavailable':
      return {
        label: t('bots.webhooks.calls.unavailable', 'Unavailable'),
        detail: join(row.reason, sample)
      }
    case 'completed':
      return { label: t('bots.webhooks.calls.completed', 'Done'), detail: join(sample) }
    case 'failed':
      return { label: t('bots.webhooks.calls.failed', 'Failed'), detail: join(row.reason, sample) }
    case 'unverifiable':
      return {
        label: t('bots.webhooks.calls.unverifiable', 'Unverifiable'),
        detail: join(
          t('bots.webhooks.calls.unverifiableDetail', '{{bot}}’s computer can’t be reached', bot),
          sample
        )
      }
  }
}
