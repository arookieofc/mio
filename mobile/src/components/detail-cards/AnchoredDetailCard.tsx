/** Below a trigger by the card's leading/top edges, or above it by its trailing/bottom edges. */
export type DetailCardPlacement =
  | { side: 'below'; left: number; top: number }
  | { side: 'above'; right: number; bottom: number }

export type DetailCardAnchor = DetailCardPlacement & { origin: { x: number; y: number } }
