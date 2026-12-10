// Key material never leaves the main process: any bearer token, API key, JWT or
// truncated key fragment in CLI output is masked before it reaches shared types or the UI.
const SECRET_PATTERNS: readonly { pattern: RegExp; replacement: string }[] = [
  { pattern: /Bearer\s+[A-Za-z0-9._~+/=-]{4,}/gi, replacement: 'Bearer \u2026' },
  { pattern: /\bsk-[A-Za-z0-9\u2026_-]{2,}/g, replacement: 'sk-\u2026' },
  {
    pattern: /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{2,}/g,
    replacement: '\u2026'
  },
  { pattern: /([?&](?:api[-_]?key|key|token|access_token)=)[^\s&]+/gi, replacement: '$1\u2026' },
  { pattern: /\u2026[A-Za-z0-9]{3,}/g, replacement: '\u2026' }
]

export function redactMagpieSecrets(text: string): string {
  let result = text
  for (const { pattern, replacement } of SECRET_PATTERNS) {
    result = result.replace(pattern, replacement)
  }
  return result
}

const KEY_FRAGMENT_HINT = /(?:\bsk-|\bkey\b|\u2026[A-Za-z0-9]|[A-Za-z0-9]\u2026)/i

/** True when the text looks like it carried key material (even after masking). */
export function looksLikeKeyMaterial(text: string): boolean {
  return KEY_FRAGMENT_HINT.test(text)
}
