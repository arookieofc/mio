import { access, rm } from 'node:fs/promises'
import { runProcess } from '@mio/process-host'

/** One `mio serve service install` unit; profiles other than the default carry a hash suffix. */
export type InstalledServeServiceUnit = {
  manager: 'launchd' | 'systemd'
  name: string
  unitPath: string
}

export type ServeServiceRun = (
  program: string,
  args: string[]
) => Promise<{ code: number | null; out: string }>

export const runServeServiceManager: ServeServiceRun = async (program, args) => {
  try {
    const result = await runProcess({ program, args, timeoutMs: 20_000 })
    return { code: result.timedOut ? null : result.code, out: `${result.stdout}${result.stderr}` }
  } catch (error) {
    return { code: null, out: error instanceof Error ? error.message : String(error) }
  }
}

/** Stops the unit, then deletes it; true when a unit file was there. */
export async function removeServeServiceUnit(
  unit: InstalledServeServiceUnit,
  run: ServeServiceRun,
  uid: number
): Promise<boolean> {
  await (unit.manager === 'launchd'
    ? run('launchctl', ['bootout', `gui/${uid}/${unit.name}`])
    : run('systemctl', ['--user', 'disable', '--now', unit.name]))
  const existed = await access(unit.unitPath).then(
    () => true,
    () => false
  )
  await rm(unit.unitPath, { force: true })
  if (unit.manager === 'systemd') {
    await run('systemctl', ['--user', 'daemon-reload'])
  }
  return existed
}
