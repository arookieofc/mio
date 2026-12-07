function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

const AX_TREE = {
  nodes: [
    {
      nodeId: '1',
      childIds: [],
      role: { type: 'role', value: 'RootWebArea' },
      name: { type: 'computed', value: '' }
    }
  ]
}

export function readCdpMethod(args: unknown): string {
  if (!isRecord(args) || !isRecord(args.args)) {
    return ''
  }
  const method = args.args.method
  return typeof method === 'string' ? method : ''
}

export async function invokeBrowserCdpStub(command: string, args: unknown) {
  if (command === 'poc_browser_cdp_subscribe') {
    return undefined
  }
  if (command !== 'poc_browser_cdp') {
    return undefined
  }
  if (readCdpMethod(args) === 'Accessibility.getFullAXTree') {
    return AX_TREE
  }
  return { result: {} }
}
