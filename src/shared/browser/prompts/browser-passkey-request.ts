/** What an agent should do about a page's pending passkey request. */
export function formatBrowserPasskeyRequest(origin: string, dismissCommand: string): string {
  return `${origin} is waiting for a passkey or security key, which you can't provide. Ask the user to finish it, or run \`${dismissCommand}\` to cancel it.`
}
