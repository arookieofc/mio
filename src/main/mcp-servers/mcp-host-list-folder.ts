import { join } from 'node:path'
import { getProfileUserDataPath } from '../mio-profiles/profile-storage-paths'

/** `<userData>/mcp-servers`; the host's MCP list is `.mio/bot-tools.json` inside, as in a bot's home. */
export const mcpHostListFolder = (): string => join(getProfileUserDataPath(), 'mcp-servers')
