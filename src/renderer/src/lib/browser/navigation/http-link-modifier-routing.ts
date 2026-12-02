/** Shift traditionally forces system browser; the inversion setting instead chooses the other destination when system is already default. */
export function resolveModifierRouting(
  modifierHeld: boolean,
  openLinksInApp: boolean,
  modifierInverts: boolean
): { wantsMio: boolean; wantsSystemBrowser: boolean } {
  if (!modifierHeld) {
    return { wantsMio: false, wantsSystemBrowser: false }
  }
  if (!modifierInverts) {
    return { wantsMio: false, wantsSystemBrowser: true }
  }
  return { wantsMio: !openLinksInApp, wantsSystemBrowser: openLinksInApp }
}
