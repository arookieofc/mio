import { slashCommandDescriptionTable } from './native-chat-slash-command-description-table'

export const OMP_SLASH_COMMAND_DESCRIPTIONS = slashCommandDescriptionTable([
  ['clear', 'Clear context while keeping the session', 'clearKeepSession'],
  ['context', 'Show estimated context usage', 'contextEstimated'],
  ['model', 'Open the model selector in Terminal', 'modelTerminal'],
  ['rename', 'Rename the session', 'renameSession'],
  ['new', 'Start a new session', 'newSession'],
  ['resume', 'Resume a session; without arguments, choose in Terminal', 'resumeSession'],
  ['fork', 'Fork from a previous message in Terminal', 'forkMessage'],
  ['plan', 'Toggle plan mode', 'planToggle'],
  ['usage', 'Show provider usage and limits', 'usageProvider'],
  ['switch', 'Open the temporary model selector in Terminal', 'switch'],
  ['branch', 'Rewind to a previous message in Terminal', 'branch'],
  ['tree', 'Browse the session tree in Terminal', 'tree'],
  ['session', 'Show session information and controls', 'session'],
  ['fast', 'Toggle priority service tier', 'fast'],
  ['tools', 'Show tools visible to the agent', 'tools'],
  ['jobs', 'Show background jobs', 'jobs'],
  ['git', 'Open the Git viewer in Terminal', 'git'],
  ['export', 'Export the session to HTML', 'export'],
  ['settings', 'Open settings in Terminal', 'settings'],
  ['extensions', 'Open the extension dashboard in Terminal', 'extensions'],
  ['hotkeys', 'Show keyboard shortcuts in Terminal', 'hotkeys']
])
