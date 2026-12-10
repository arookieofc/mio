// @protected-copy scope=file
/** Codes sharing a bot throws, which the owner's dialogs map to their own words. */
export const BOT_SHARE_ERRORS = {
  blocked: 'bot_share_secret_found',
  noteSecret: 'bot_share_note_secret',
  expired: 'bot_share_preview_expired',
  prepareAgain: 'bot_share_prepare_again',
  stopped: 'bot_share_link_stopped',
  moved: 'bot_share_link_moved',
  /** The Mio Cloud this app talks to has bot sharing turned off. */
  unavailable: 'bot_share_unavailable',
  /** Mio Cloud refused the bot's picture. */
  avatarRefused: 'bot_share_avatar_refused',
  /** Over Mio Cloud's package size limits or the account's storage. */
  tooLarge: 'bot_share_too_large',
  /** Signed out of Mio. */
  signIn: 'bot_share_sign_in',
  /** The Mio sign-in needs renewing. */
  reconnect: 'bot_share_reconnect'
} as const

export type BotShareErrorCode = (typeof BOT_SHARE_ERRORS)[keyof typeof BOT_SHARE_ERRORS]

type Translate = (key: string, fallback: string, values?: Record<string, unknown>) => string

const CODES = Object.values(BOT_SHARE_ERRORS)

export function botShareErrorCode(cause: unknown): BotShareErrorCode | null {
  const message = cause instanceof Error ? cause.message : ''
  return CODES.find((code) => message.includes(code)) ?? null
}

export function botShareErrorCopy(
  code: BotShareErrorCode,
  t: Translate,
  typographicApostrophes = false
): string {
  switch (code) {
    case BOT_SHARE_ERRORS.blocked:
      return t(
        'bots.share.error.blocked',
        'A secret was found in what would be shared. Remove it, then try again.'
      )
    case BOT_SHARE_ERRORS.noteSecret:
      return t(
        'bots.share.error.noteSecret',
        'The setup note looks like it holds a secret. Remove it, then try again.'
      )
    case BOT_SHARE_ERRORS.expired:
      return t('bots.share.error.expired', 'This share preview expired. Open Share bot again.')
    case BOT_SHARE_ERRORS.prepareAgain:
      return t(
        'bots.share.error.prepareAgain',
        'This bot was shared from another window meanwhile. Open Share bot again.'
      )
    case BOT_SHARE_ERRORS.stopped:
      return t('bots.share.error.stopped', 'This link was stopped. Publish to make a new link.')
    case BOT_SHARE_ERRORS.moved:
      return t(
        'bots.share.error.moved',
        'This link was updated somewhere else. Open Share bot again to see it.'
      )
    case BOT_SHARE_ERRORS.unavailable:
      return t(
        'bots.share.error.unavailable',
        typographicApostrophes
          ? 'Mio Cloud doesn’t accept bot shares yet.'
          : "Mio Cloud doesn't accept bot shares yet."
      )
    case BOT_SHARE_ERRORS.avatarRefused:
      return t(
        'bots.share.error.avatarRefused',
        typographicApostrophes
          ? 'Mio Cloud refused the bot’s picture. Pick another picture, then try again.'
          : "Mio Cloud refused the bot's picture. Pick another picture, then try again."
      )
    case BOT_SHARE_ERRORS.tooLarge:
      return t(
        'bots.share.error.tooLarge',
        'This bot is too large to share. Leave out some memory or skills, then try again.'
      )
    case BOT_SHARE_ERRORS.signIn:
      return t('bots.share.signIn', 'Sign in to Mio to share.')
    case BOT_SHARE_ERRORS.reconnect:
      return t('bots.share.reconnect', 'Sign in to Mio again to share.')
  }
}
