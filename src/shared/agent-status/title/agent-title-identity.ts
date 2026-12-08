import { createAgentTitleClassifiers } from './agent-title-classification'

export const { isClaudeAgent, getAgentLabel } = createAgentTitleClassifiers('display')
