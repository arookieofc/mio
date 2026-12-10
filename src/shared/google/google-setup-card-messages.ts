import type { CopyTranslate } from '../i18n/english-translate'
import {
  GOOGLE_SETUP_ALLOW_NAMES_UP_TO,
  type GoogleSetupAction,
  type GoogleSetupBlocker
} from './google-setup-blocker'
import type { GoogleServiceChoice } from './google-scopes'
import type { GoogleConsoleStep } from './google-console-setup'
import type { GoogleSetupStep } from './google-setup-run'

type GoogleSetupCopy = {
  say: CopyTranslate
  services: (choices: readonly GoogleServiceChoice[]) => string
  step: (step: GoogleSetupStep) => string
}

export function googleSetupActionText(action: GoogleSetupAction, copy: GoogleSetupCopy): string {
  const { say, services } = copy
  switch (action.id) {
    case 'make-new-key':
      return say('action.makeNewKey', 'Make a new key')
    case 'import-key':
      return say('action.importKey', 'Import a key file')
    case 'allow':
      return action.services.length <= GOOGLE_SETUP_ALLOW_NAMES_UP_TO
        ? say('action.allow', 'Allow {{services}}', { services: services(action.services) })
        : say('action.signInAgain', 'Sign in again')
    case 'continue-without':
      return say('action.continueWithout', 'Continue without them')
    case 'keep-account':
      return say('action.keep', 'Keep {{email}}', { email: action.email })
    case 'sign-in-again':
      return action.email
        ? say('action.signInAs', 'Sign in as {{email}}', { email: action.email })
        : say('action.signInAgain', 'Sign in again')
    case 'turn-on':
      return say('action.turnOn', 'Turn on')
    case 'copy-for-admin':
      return say('action.copyForAdmin', 'Copy for your admin')
    case 'check-again':
      return say('action.checkAgain', 'Check again')
    case 'continue':
      return say('action.continue', 'Continue')
    case 'start-over':
      return say('action.startOver', 'Start over')
    case 'let-me':
      return say('letMe', 'Let me do this one')
    case 'done':
      return say('done', 'Done')
  }
}

export function googleSetupBlockerText(blocker: GoogleSetupBlocker, copy: GoogleSetupCopy): string {
  const { say, services, step } = copy
  switch (blocker.kind) {
    case 'stopped':
      return blocker.reason
        ? say('blocker.stoppedWhy', 'Setup stopped: {{reason}}', { reason: blocker.reason })
        : say('blocker.stopped', 'Setup stopped.')
    case 'paused':
      return say('blocker.paused', 'The setup paused at {{step}}. Everything so far is saved.', {
        step: step(blocker.step)
      })
    case 'needs-user':
      return (
        blocker.note ??
        say('blocker.yourTurn', 'Your turn: {{step}}.', { step: step(blocker.step) })
      )
    case 'no-key':
      return say('blocker.noKey', 'Mio needs the app’s key first.')
    case 'key-gone':
      return say(
        'blocker.keyGone',
        'This app’s key no longer works: it was removed in Google Cloud.'
      )
    case 'key-other-project':
      return say(
        'blocker.keyOtherProject',
        'The saved key is for project {{keyProject}}, not {{project}}.',
        { keyProject: blocker.keyProjectId, project: blocker.projectId }
      )
    case 'other-account':
      return say(
        'blocker.otherAccount',
        'You signed in as {{signedIn}}; this setup was for {{wanted}}.',
        { signedIn: blocker.signedIn, wanted: blocker.wanted }
      )
    case 'signed-out':
      return say('blocker.signedOut', 'The sign-in for {{email}} ended.', {
        email: blocker.email
      })
    case 'needs-permission':
      return say(
        'blocker.needsPermission',
        'Almost there: allow {{services}}. Google shows a box for each one; tick them all.',
        { services: services(blocker.services) }
      )
    case 'api-off':
      return say('blocker.apiOff', '{{services}} is turned off in Google Cloud.', {
        services: services(blocker.services)
      })
    case 'admin-blocked':
      return say('blocker.adminBlocked', 'Your company’s Google admin blocked {{services}}.', {
        services: services(blocker.services)
      })
    case 'check-failed':
      return say('blocker.checkFailed', 'Mio couldn’t check {{services}}.', {
        services: services(blocker.services)
      })
  }
}

export function googleSetupStepNotes(
  step: GoogleConsoleStep,
  kind: 'work' | 'personal' | undefined,
  say: CopyTranslate
): string[] {
  switch (step) {
    case 'project':
      return [
        say('project.account', 'Check the account at the top right is the one you want.'),
        say('project.create', 'Click <b>Create</b>. The name doesn’t matter.')
      ]
    case 'apis':
      return [
        say('apis.project', 'Check the project at the top is the one you just made.'),
        say('apis.enable', 'Click <b>Next</b>, then <b>Enable</b>.')
      ]
    case 'branding':
      return [
        say('branding.start', 'Click <b>Get started</b>.'),
        say('branding.name', 'App name <b>Mio</b>, and your email as the support email.'),
        kind === 'personal'
          ? say('branding.external', 'Audience: <b>External</b>.')
          : kind === 'work'
            ? say('branding.internal', 'Audience: <b>Internal</b>.')
            : say(
                'branding.either',
                'Audience: <b>External</b> for a Gmail account, <b>Internal</b> for a work account.'
              ),
        say('branding.contact', 'Your email as the contact email.'),
        say(
          'branding.agree',
          'Tick <b>I agree to the Google API Services: User Data Policy</b>, then <b>Create</b>.'
        )
      ]
    case 'links':
      return [
        say(
          'links.domain',
          'Under <b>App domain</b>, paste the home page and privacy policy links.'
        ),
        say('links.authorized', 'Under <b>Authorized domains</b>, add the domain.'),
        say('links.save', 'Click <b>Save</b>.')
      ]
    case 'publish':
      return [
        say('publish.publish', 'Click <b>Publish app</b>, then <b>Confirm</b>.'),
        say('publish.why', 'A published app keeps you signed in past 7 days.')
      ]
    case 'client':
      return [
        say('client.type', 'Application type: <b>Desktop app</b>, then <b>Create</b>.'),
        say('client.agent', 'If you see <b>Use this client for an AI-powered agent</b>, tick it.'),
        say('client.download', 'Click <b>Download JSON</b>. Mio saves the key.')
      ]
  }
}
