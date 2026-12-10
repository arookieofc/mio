import { expect, it } from 'vitest'
import { stripRetiredGlobalSettings } from './terminal-settings-migrations'

it('drops old workspace modes while keeping independent layout preferences', () => {
  const stored = {
    workspaceMode: 'work',
    toolsSidebarPosition: 'right',
    experimentalAppRail: false
  }
  expect(stripRetiredGlobalSettings(stored)).toEqual({ experimentalAppRail: false })
})

it("drops only an Antigravity Command whose program is Mio's deleted agy copy", () => {
  const mioCopies = [
    '/Users/me/Library/Application\\ Support/mio/agent-runtimes/agy/1.5.16/agy',
    '"/home/me/.config/mio/agent-runtimes/agy/1.5.16/agy" --verbose',
    'NO_COLOR=1 /home/me/.config/mio/agent-runtimes/agy/1.5.16/agy',
    '& "C:\\Users\\me\\AppData\\Roaming\\mio\\agent-runtimes\\agy\\1.5.16\\agy.exe"'
  ]
  for (const antigravity of mioCopies) {
    const stored = {
      agentCmdOverrides: { antigravity, claude: '/opt/claude' },
      antigravityManagedAgyEnabled: false
    }
    expect(stripRetiredGlobalSettings(stored)).toEqual({
      agentCmdOverrides: { claude: '/opt/claude' }
    })
  }
  for (const antigravity of [
    '/Users/me/.local/bin/agy',
    'agy --log-file /tmp/agent-runtimes/agy/1.5.16/agy'
  ]) {
    const own = { agentCmdOverrides: { antigravity } }
    expect(stripRetiredGlobalSettings(own)).toEqual(own)
  }
})
