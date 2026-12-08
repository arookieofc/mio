import type {
  AgentJournalQuestion,
  AgentJournalQuestionItem
} from '../../../shared/agent-session/journal/agent-session-journal-types'
import {
  isValidAgentSessionQuestionAnswers,
  legacyAgentSessionQuestionAnswers,
  type AgentSessionPromptResponse,
  type AgentSessionQuestionAnswer
} from '../../../shared/agent-session/requests/prompts/agent-session-question-answer'
import { pendingAcpResolution } from '../acp-dialects/acp-dialect'
import { AcpRpcError } from '../transport/acp-errors'

export function acpQuestionGroup(questions: AgentJournalQuestion[]): AgentJournalQuestionItem {
  return {
    kind: 'question',
    question: questions[0]!.question,
    options: questions[0]!.options,
    questions,
    resolution: pendingAcpResolution
  }
}

export function readAcpQuestionAnswers(
  body: AgentJournalQuestionItem,
  response: AgentSessionPromptResponse
): AgentSessionQuestionAnswer[] | null {
  return response.kind === 'answers'
    ? response.answers
    : legacyAgentSessionQuestionAnswers(body, response.optionId)
}

export function requireAcpQuestionAnswers(
  body: AgentJournalQuestionItem,
  questions: AgentJournalQuestion[],
  response: AgentSessionPromptResponse,
  invalidMessage = 'Question answer must answer every offered question'
): AgentSessionQuestionAnswer[] {
  const answers = readAcpQuestionAnswers(body, response)
  if (!answers || !isValidAgentSessionQuestionAnswers(questions, answers)) {
    throw new AcpRpcError(-32602, invalidMessage)
  }
  return answers
}
