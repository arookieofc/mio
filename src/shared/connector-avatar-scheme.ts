/** A connector asker's picture, fetched once by the desktop and served from its cache. */
export const CONNECTOR_AVATAR_SCHEME = 'mio-connector-avatar'
const PREFIX = `${CONNECTOR_AVATAR_SCHEME}://image/`

function base64Url(text: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function connectorAvatarSrc(avatarUrl: string): string {
  return `${PREFIX}${base64Url(avatarUrl)}`
}
