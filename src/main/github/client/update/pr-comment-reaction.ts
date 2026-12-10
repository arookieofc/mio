import type { GitHubReactionContent } from '../../../../shared/github/comments/comment-types'
import type { LocalGitExecOptions } from '../../repositories/github-repository-identity'
import { resolveGitHubRepoExecution } from '../../repositories/github-api-repository'
import type { GitHubRepositoryIdentity as GitHubApiRepository } from '../../../../shared/github/repositories/repository-identity'
import { toGraphQLReactionContent } from '../../comments/comment-reactions'
import { runPullRequestGraphqlUpdate } from './run-pr-graphql-update'
export async function setPRCommentReaction(
  repoPath: string,
  reactionSubjectId: string,
  content: GitHubReactionContent,
  reacted: boolean,
  connectionId?: string | null,
  prRepo?: GitHubApiRepository | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<boolean> {
  const mutation = reacted ? 'addReaction' : 'removeReaction'
  const query = `mutation($subjectId: ID!, $content: ReactionContent!) {
    ${mutation}(input: { subjectId: $subjectId, content: $content }) {
      subject { id }
    }
  }`
  const { ownerRepo, ghOptions } = await resolveGitHubRepoExecution(
    repoPath,
    prRepo,
    connectionId,
    localGitOptions
  )
  if (!ownerRepo) {
    return false
  }
  return runPullRequestGraphqlUpdate(ownerRepo, ghOptions, mutation, query, () => [
    `subjectId=${reactionSubjectId}`,
    `content=${toGraphQLReactionContent(content)}`
  ])
}
