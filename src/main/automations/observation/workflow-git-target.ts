import { folderIdOfSelector } from '../../../shared/workspace/identity/workspace-scope'
import { gitExecFileAsync } from '../../git/command-runner/git-exec-file'
import { requireRuntimeGitProvider } from '../../runtime/integrations/git/runtime-git-command-target'
import type { MioRuntimeService } from '../../runtime/mio-runtime'

export type ProjectWorkflowRuntime = Pick<
  MioRuntimeService,
  | 'getRuntimeGitStatus'
  | 'bulkStageRuntimeGitPaths'
  | 'commitRuntimeGit'
  | 'resolveRuntimeFileTarget'
>

export async function resolveWorkflowGit(
  runtime: ProjectWorkflowRuntime,
  target: Awaited<ReturnType<ProjectWorkflowRuntime['resolveRuntimeFileTarget']>>
) {
  const { id, path } = target.worktree
  if (!folderIdOfSelector(id)) {
    const workspace = `id:${id}`
    return {
      status: () => runtime.getRuntimeGitStatus(workspace),
      stage: () => runtime.bulkStageRuntimeGitPaths(workspace, [], 'all'),
      commit: (message: string) => runtime.commitRuntimeGit(workspace, message)
    }
  }

  const provider = requireRuntimeGitProvider(target)
  const assertCheckoutRoot = async () => {
    const prefix = await gitExecFileAsync(['rev-parse', '--show-prefix'], { cwd: path })
    if (prefix.stdout.replace(/\r?\n$/, '')) {
      throw new Error('Select the Git checkout root for a workflow with managed Git steps.')
    }
  }
  await assertCheckoutRoot()
  return {
    status: () => provider.getStatus(path),
    stage: async () => {
      await assertCheckoutRoot()
      await provider.bulkStageFiles(path, [], 'all')
    },
    commit: async (message: string) => {
      await assertCheckoutRoot()
      return provider.commit(path, message)
    }
  }
}
