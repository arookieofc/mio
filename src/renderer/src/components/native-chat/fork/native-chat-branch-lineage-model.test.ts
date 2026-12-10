import { describe, expect, it } from 'vitest'
import {
  nativeChatBranchLineage,
  type NativeChatBranchNodeInput
} from './native-chat-branch-lineage-model'

function node(
  sessionId: string,
  parentSessionId: string | null,
  name: string | null = sessionId
): NativeChatBranchNodeInput {
  return { sessionId, parentSessionId, name }
}

describe('nativeChatBranchLineage', () => {
  it('walks the ancestor chain root-first and separates siblings from children', () => {
    const lineage = nativeChatBranchLineage(
      [
        node('root', null, 'Root'),
        node('source', 'root', 'Source'),
        node('sibling-b', 'source', 'Zeta'),
        node('sibling-a', 'source', 'Alpha'),
        node('current', 'source', 'Current'),
        node('child-b', 'current', 'Beta'),
        node('child-a', 'current', 'Alpha')
      ],
      'current'
    )

    expect(lineage.ancestors.map((entry) => entry.sessionId)).toEqual(['root', 'source'])
    expect(lineage.current?.sessionId).toBe('current')
    expect(lineage.siblings.map((entry) => entry.sessionId)).toEqual(['sibling-a', 'sibling-b'])
    expect(lineage.children.map((entry) => entry.sessionId)).toEqual(['child-a', 'child-b'])
    expect(lineage.missingParentId).toBeNull()
    expect(lineage.cycles).toEqual([])
  })

  it('reports a parent the snapshot does not list without inventing ancestors', () => {
    const lineage = nativeChatBranchLineage(
      [node('current', 'elsewhere', 'Current'), node('other', null, 'Other')],
      'current'
    )

    expect(lineage.ancestors).toEqual([])
    expect(lineage.current?.parentSessionId).toBe('elsewhere')
    expect(lineage.missingParentId).toBe('elsewhere')
    expect(lineage.siblings).toEqual([])
  })

  it('lets a host-declared missing source outrank a dangling parent id', () => {
    const lineage = nativeChatBranchLineage(
      [{ ...node('current', 'deleted', 'Current'), sourceMissing: true }],
      'current'
    )

    expect(lineage.missingParentId).toBeNull()
    expect(lineage.current?.sourceMissing).toBe(true)
  })

  it('stops a self-parent loop after recording the current node once', () => {
    const lineage = nativeChatBranchLineage([node('current', 'current', 'Current')], 'current')

    expect(lineage.ancestors).toEqual([])
    expect(lineage.cycles).toEqual(['current'])
    expect(lineage.current?.sessionId).toBe('current')
  })

  it('stops a multi-chat cycle and still shows both siblings once', () => {
    const lineage = nativeChatBranchLineage(
      [
        node('a', 'b', 'A'),
        node('b', 'a', 'B'),
        node('current', 'a', 'Current'),
        node('sibling', 'a', 'Sibling')
      ],
      'current'
    )

    expect(lineage.ancestors.map((entry) => entry.sessionId)).toEqual(['b', 'a'])
    expect(lineage.cycles).toEqual(['a'])
    expect(lineage.siblings.map((entry) => entry.sessionId)).toEqual(['b', 'sibling'])
  })

  it('keeps an unwalkable node honest when the current chat is not listed', () => {
    const lineage = nativeChatBranchLineage([node('other', null, 'Other')], 'unlisted')

    expect(lineage.current).toBeNull()
    expect(lineage.ancestors).toEqual([])
    expect(lineage.siblings).toEqual([])
    expect(lineage.children).toEqual([])
  })
})
