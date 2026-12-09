// Recent calls in words: the cloud's verdict, then the run's outcome in the run history's own labels.
import { translate } from '@/i18n/i18n'
import type { AutomationBotResultsTo } from '../../../../../shared/automations/automation-definition'
import type { WebhookCallRow } from '../../../../../shared/rpc-contract/webhooks-params'
import { webhookCallLine as shareWebhookCallLine } from '../../../../../shared/bots/webhook-copy'

/** One Recent calls line: what happened, then why. The cloud's verdict and the run's outcome stay apart. */
export function webhookCallLine(
  row: WebhookCallRow,
  botName: string,
  resultsTo: AutomationBotResultsTo
): { label: string; detail: string } {
  return shareWebhookCallLine(row, botName, resultsTo, translate)
}
