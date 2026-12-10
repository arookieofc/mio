import { translate } from '@/i18n/i18n'
import type {
  GoogleSetupAction,
  GoogleSetupBlocker
} from '../../../../../../shared/google/google-setup-blocker'
import {
  googleSetupActionText as actionText,
  googleSetupBlockerText as blockerText
} from '../../../../../../shared/google/google-setup-card-messages'
import { googleSetupServicesList, googleSetupStepTitle } from './google-setup-card-copy'

const copy: Parameters<typeof actionText>[1] = {
  say: (key, fallback, ...options) =>
    translate(`bots.googleSetup.${key === 'done' ? 'step.done' : key}`, fallback, ...options),
  services: googleSetupServicesList,
  step: (step) => googleSetupStepTitle(step, [])
}

export function googleSetupActionText(action: GoogleSetupAction): string {
  return actionText(action, copy)
}

export function googleSetupBlockerText(blocker: GoogleSetupBlocker): string {
  return blockerText(blocker, copy)
}
