import { slashCommandDescriptionTable } from './native-chat-slash-command-description-table'

export const OPENCODE_SLASH_COMMAND_DESCRIPTIONS = slashCommandDescriptionTable([
  ['models', 'Open the model selector in Terminal', 'modelTerminal'],
  ['agents', 'Choose the agent in Terminal', 'agentsTerminal'],
  ['sessions', 'Switch sessions in Terminal', 'sessionsTerminal'],
  ['skills', 'Browse skills in Terminal', 'skillsTerminal'],
  ['mcps', 'Manage MCP servers in Terminal', 'mcpsTerminal'],
  ['connect', 'Connect a provider in Terminal', 'connectTerminal'],
  ['status', 'View status in Terminal', 'statusTerminal'],
  ['themes', 'Choose a theme in Terminal', 'themesTerminal'],
  ['diff', 'Open the diff viewer in Terminal', 'diffTerminal'],
  ['editor', 'Open your editor in Terminal', 'editorTerminal'],
  ['debug', 'View debug info in Terminal', 'debugTerminal'],
  ['help', 'Show help in Terminal', 'helpTerminal'],
  ['fork', 'Fork the session in Terminal', 'forkSessionTerminal'],
  ['rename', 'Rename the session in Terminal', 'renameSessionTerminal'],
  ['timeline', 'Browse the session timeline in Terminal', 'timelineTerminal'],
  ['export', 'Export the session in Terminal', 'exportTerminal']
])
