import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter, dirname } from 'node:path'

export function createDaemonOracleDocker(repo) {
  const bundledDocker = '/Applications/Docker.app/Contents/Resources/bin/docker'
  const docker = process.env.MIO_DOCKER ?? (existsSync(bundledDocker) ? bundledDocker : 'docker')
  const dockerDirectory = dirname(docker)
  const env = {
    ...process.env,
    MIO_BACKGROUND_LAUNCH: '1',
    ...(dockerDirectory !== '.'
      ? { PATH: `${dockerDirectory}${delimiter}${process.env.PATH ?? ''}` }
      : {})
  }
  const platform =
    process.env.MIO_DOCKER_PLATFORM ?? (process.arch === 'arm64' ? 'linux/arm64' : 'linux/amd64')

  function runDocker(args, allowFailure = false) {
    const result = spawnSync(docker, args, {
      cwd: repo,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      env
    })
    if (result.error) {
      throw result.error
    }
    if (result.status !== 0 && !allowFailure) {
      process.stdout.write(result.stdout ?? '')
      process.stderr.write(result.stderr ?? '')
      throw new Error(`docker ${args[0]} failed with ${result.status}`)
    }
    return result
  }

  return { platform, runDocker }
}
