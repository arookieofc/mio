import { describe, expect, it } from 'vitest'
import type { AgentStatusOrchestrationContext } from '../../../../../shared/agent-status/contracts/agent-status-types'
import {
  classifyChildAgents,
  type ChildAgentClassifiableThread
} from './activity-thread-child-agent'

function orchestration(taskId: string, parentPaneKey?: string): AgentStatusOrchestrationContext {
  return {
    taskId,
    dispatchId: `dispatch-${taskId}`,
    ...(parentPaneKey ? { parentPaneKey } : {})
  }
}

function thread(
  paneKey: string,
  entryOrchestration?: AgentStatusOrchestrationContext
): ChildAgentClassifiableThread {
  return {
    paneKey,
    currentAgentState: null,
    currentAgentEntry: null,
    latestEvent: null,
    events: [],
    ...(entryOrchestration
      ? { paneEntry: { terminalHandle: undefined, orchestration: entryOrchestration } }
      : {})
  }
}

const PARENT = 'structured-agent-session-parent:leaf-parent'
const CHILD = 'structured-agent-session-child:leaf-child'
const MISSING = 'structured-agent-session-missing:leaf-missing'

describe('classifyChildAgents restored lineage', () => {
  it('nests an entry-less restored worker under its parent from durable runtime context', () => {
    const runtime: Record<string, AgentStatusOrchestrationContext> = {
      [CHILD]: orchestration('task-1', PARENT)
    }
    const classification = classifyChildAgents([thread(PARENT), thread(CHILD)], runtime)
    expect(classification.parentPaneKeyByChild.get(CHILD)).toBe(PARENT)
    expect(classification.hidden.has(CHILD)).toBe(true)
  })

  it('leaves a restored worker top-level when its parent session is not shown', () => {
    const runtime: Record<string, AgentStatusOrchestrationContext> = {
      [CHILD]: orchestration('task-1', MISSING)
    }
    const classification = classifyChildAgents([thread(CHILD)], runtime)
    expect(classification.parentPaneKeyByChild.size).toBe(0)
    expect(classification.hidden.size).toBe(0)
  })

  it('prefers the thread entry lineage over a stale runtime context', () => {
    const runtime: Record<string, AgentStatusOrchestrationContext> = {
      [CHILD]: orchestration('task-1', MISSING)
    }
    const threads = [thread(PARENT), thread(CHILD, orchestration('task-2', PARENT))]
    const classification = classifyChildAgents(threads, runtime)
    expect(classification.parentPaneKeyByChild.get(CHILD)).toBe(PARENT)
  })

  it('keeps workers flat when the runtime context carries no parent', () => {
    const runtime: Record<string, AgentStatusOrchestrationContext> = {
      [CHILD]: orchestration('task-1')
    }
    const classification = classifyChildAgents([thread(PARENT), thread(CHILD)], runtime)
    expect(classification.parentPaneKeyByChild.size).toBe(0)
  })
})
