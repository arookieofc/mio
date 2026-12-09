import type { MRComment } from '../../../shared/gitlab/gitlab-types'

export type CreatedGitLabNote = {
  id?: number
  author?: { username?: string; avatar_url?: string; state?: string } | null
  body?: string
  created_at?: string
}

export function mapCreatedGitLabNote(note: CreatedGitLabNote, body: string): MRComment {
  return {
    id: note.id ?? Date.now(),
    author: note.author?.username ?? 'You',
    authorAvatarUrl: note.author?.avatar_url ?? '',
    body: note.body ?? body,
    createdAt: note.created_at ?? new Date().toISOString(),
    // GitLab's note response omits a permalink; the renderer can use the parent URL.
    url: '',
    isBot: note.author?.state === 'bot'
  }
}
