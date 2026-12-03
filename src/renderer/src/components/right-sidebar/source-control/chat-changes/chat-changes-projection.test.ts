import { expect, it } from 'vitest'
import { formatChatChangeDisplayPath, filterChatChangeFiles } from './chat-changes-projection'
import { nativeChatTurnDiffs } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'

it('preserves the original file target while searching workspace-relative paths on both hosts', () => {
  for (const [root, path] of [
    ['C:/Users/dev/repo', 'C:\\Users\\dev\\repo\\src\\example.ts'],
    ['/home/dev/repo', '/home/dev/repo/src/example.ts']
  ]) {
    const diff = nativeChatTurnDiffs(
      [
        {
          id: 'edit',
          role: 'assistant',
          source: 'transcript',
          timestamp: 1,
          blocks: [
            {
              type: 'tool-call',
              name: 'Write',
              state: 'completed',
              input: { file_path: path, content: 'ok' }
            }
          ]
        }
      ],
      ['turn']
    ).get('turn')!
    expect(formatChatChangeDisplayPath(path!, root)).toEqual({
      fileName: 'example.ts',
      dirPath: 'src',
      relativePath: 'src/example.ts'
    })
    expect(filterChatChangeFiles(diff.files, 'SRC/EXAMPLE', root)[0]?.path).toBe(path)
  }
})
