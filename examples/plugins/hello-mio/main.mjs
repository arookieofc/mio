// Sample plugin runs in a lazily forked plain-Node worker; its default export receives commands, events and capability-gated host API.
export default function activate(mio) {
  mio.commands.register('hello-ping', async () => {
    const stored = await mio.host.call('storage.get', { key: 'pings' })
    const count = (typeof stored?.value === 'number' ? stored.value : 0) + 1
    await mio.host.call('storage.set', { key: 'pings', value: count })
    // A string result is shown as-is in Mio; objects are shown as JSON.
    return count === 1 ? 'Pong! First ping.' : `Pong! ${count} pings so far.`
  })

  mio.events.on('workspace.created', async (payload) => {
    mio.log(`${payload.kind} created: ${payload.workspaceId} at ${payload.path}`)
    await mio.host.call('notifications.show', {
      title: 'Workspace created',
      body: payload.path
    })
  })

  mio.events.on('agent.status.changed', (payload) => {
    mio.log(`agent status: ${payload.state} in ${payload.workspaceId ?? 'unknown workspace'}`)
  })
}
