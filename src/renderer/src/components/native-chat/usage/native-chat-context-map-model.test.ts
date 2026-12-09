import { describe, expect, it } from 'vitest'
import { summarizeContextUsage } from '../../../../../shared/native-chat/native-chat-context-usage-summary'
import {
  nativeChatContextMapLayout,
  type NativeChatContextMapTile
} from './native-chat-context-map-model'

function usage(
  rows: { name: string; tokens: number; deferred?: true }[],
  overrides: { usedTokens?: number; windowTokens?: number; estimated?: boolean } = {}
) {
  return summarizeContextUsage({
    usedTokens: overrides.usedTokens ?? 60,
    windowTokens: overrides.windowTokens ?? 100,
    percentage: 60,
    estimated: overrides.estimated ?? false,
    categories: rows
  })
}

function area(tile: NativeChatContextMapTile): number {
  return tile.width * tile.height
}

function overlaps(left: NativeChatContextMapTile, right: NativeChatContextMapTile): boolean {
  const epsilon = 1e-9
  return (
    left.x < right.x + right.width - epsilon &&
    right.x < left.x + left.width - epsilon &&
    left.y < right.y + right.height - epsilon &&
    right.y < left.y + left.height - epsilon
  )
}

function expectTilesFillMap(tiles: readonly NativeChatContextMapTile[]): void {
  expect(tiles.reduce((sum, tile) => sum + area(tile), 0)).toBeCloseTo(10_000, 6)
  for (const tile of tiles) {
    expect(tile.x).toBeGreaterThanOrEqual(0)
    expect(tile.y).toBeGreaterThanOrEqual(0)
    expect(tile.width).toBeGreaterThan(0)
    expect(tile.height).toBeGreaterThan(0)
    expect(tile.x + tile.width).toBeLessThanOrEqual(100 + 1e-9)
    expect(tile.y + tile.height).toBeLessThanOrEqual(100 + 1e-9)
  }
  for (let left = 0; left < tiles.length; left += 1) {
    for (let right = left + 1; right < tiles.length; right += 1) {
      expect(overlaps(tiles[left], tiles[right])).toBe(false)
    }
  }
}

describe('nativeChatContextMapLayout', () => {
  it('fills the map with counted rows and the free remainder', () => {
    const layout = nativeChatContextMapLayout(
      usage([
        { name: 'Messages', tokens: 30 },
        { name: 'Tools', tokens: 20 },
        { name: 'System', tokens: 10 }
      ])
    )

    expect(layout.tiles.map((tile) => [tile.kind, tile.name, tile.tokens])).toEqual(
      expect.arrayContaining([
        ['category', 'Messages', 30],
        ['category', 'Tools', 20],
        ['category', 'System', 10],
        ['free', null, 40]
      ])
    )
    expect(layout.freeTokens).toBe(40)
    expect(layout.tiles.find((tile) => tile.kind === 'free')?.percentage).toBe(40)
    expectTilesFillMap(layout.tiles)
  })

  it('keeps deferred rows out of the map and gives the strip proportional widths', () => {
    const layout = nativeChatContextMapLayout(
      usage(
        [
          { name: 'Messages', tokens: 50 },
          { name: 'MCP tools', tokens: 30, deferred: true },
          { name: 'Agents', tokens: 10, deferred: true }
        ],
        { usedTokens: 50 }
      )
    )

    expect(layout.countedTokens).toBe(50)
    expect(layout.deferredTokens).toBe(40)
    expect(layout.freeTokens).toBe(50)
    expect(layout.deferred.map((row) => row.width)).toEqual([75, 25])
    expect(layout.deferred.reduce((sum, row) => sum + row.width, 0)).toBe(100)
    expect(layout.tiles.some((tile) => tile.name === 'MCP tools')).toBe(false)
    expectTilesFillMap(layout.tiles)
  })

  it('folds a provider free-space row into the map free area instead of counting it', () => {
    const layout = nativeChatContextMapLayout(
      usage(
        [
          { name: 'Messages', tokens: 30 },
          { name: 'Free space', tokens: 70 }
        ],
        { usedTokens: 30, windowTokens: 100 }
      )
    )

    expect(layout.countedTokens).toBe(30)
    expect(layout.tiles.map((tile) => [tile.kind, tile.name, tile.tokens])).toEqual(
      expect.arrayContaining([
        ['category', 'Messages', 30],
        ['free', null, 70]
      ])
    )
    expect(layout.tiles).toHaveLength(2)
    expectTilesFillMap(layout.tiles)
  })

  it('shows used tokens a report does not itemize instead of folding them into free space', () => {
    const layout = nativeChatContextMapLayout(
      usage([{ name: 'Messages', tokens: 20 }], { usedTokens: 50, windowTokens: 100 })
    )

    expect(layout.tiles.find((tile) => tile.kind === 'unaccounted')).toMatchObject({
      tokens: 30,
      percentage: 30
    })
    expect(layout.freeTokens).toBe(50)
    expectTilesFillMap(layout.tiles)
  })

  it('treats an estimate with no categories as one honest used tile plus free space', () => {
    const layout = nativeChatContextMapLayout(
      usage([], { usedTokens: 25, windowTokens: 100, estimated: true })
    )

    expect(layout.tiles).toHaveLength(2)
    expect(layout.tiles.find((tile) => tile.kind === 'used')).toMatchObject({
      name: null,
      tokens: 25
    })
    expect(layout.tiles.find((tile) => tile.kind === 'free')?.tokens).toBe(75)
    expectTilesFillMap(layout.tiles)
  })

  it('fills the map when usage exceeds the window', () => {
    const layout = nativeChatContextMapLayout(
      usage([{ name: 'Messages', tokens: 130 }], {
        usedTokens: 130,
        windowTokens: 100
      })
    )

    expect(layout.freeTokens).toBe(0)
    expect(layout.tiles).toHaveLength(1)
    expect(layout.tiles[0]).toMatchObject({ x: 0, y: 0, width: 100, height: 100 })
    expectTilesFillMap(layout.tiles)
  })

  it('drops non-positive rows and windows without inventing tiles', () => {
    expect(
      nativeChatContextMapLayout(
        usage(
          [
            { name: 'Zero', tokens: 0 },
            { name: 'Negative', tokens: -5 }
          ],
          { usedTokens: 0, windowTokens: 0 }
        )
      )
    ).toMatchObject({ tiles: [], deferred: [], totalTokens: 0 })
  })
})
