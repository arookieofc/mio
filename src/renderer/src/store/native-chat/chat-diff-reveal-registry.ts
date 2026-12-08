import type { NativeChatDiffTarget } from '../../../../shared/native-chat/tools/native-chat-turn-diffs'

export type ChatDiffRevealHandler = (target: NativeChatDiffTarget, turnKey?: string) => void

type PendingChatDiffReveal = {
  target: NativeChatDiffTarget
  turnKey?: string
}

const revealHandlersByTabId = new Map<string, ChatDiffRevealHandler>()
const pendingRevealByTabId = new Map<string, PendingChatDiffReveal>()
const subagentRevealHandlers = new Map<string, (target: NativeChatDiffTarget) => void>()
const pendingSubagentReveal = new Map<string, PendingChatDiffReveal>()

export function clearChatDiffRevealsForTab(tabId: string): void {
  revealHandlersByTabId.delete(tabId)
  pendingRevealByTabId.delete(tabId)
  for (const registry of [pendingSubagentReveal, subagentRevealHandlers]) {
    for (const key of registry.keys()) {
      if (key.startsWith(`${tabId}\0`)) {
        registry.delete(key)
      }
    }
  }
}

function registerReveal(
  key: string,
  handler: ChatDiffRevealHandler,
  handlers: Map<string, ChatDiffRevealHandler>,
  pending: Map<string, PendingChatDiffReveal>
) {
  handlers.set(key, handler)
  const request = pending.get(key)
  if (request) {
    pending.delete(key)
    handler(request.target, request.turnKey)
  }
  return () => {
    if (handlers.get(key) === handler) {
      handlers.delete(key)
    }
  }
}
export function registerChatDiffRevealHandler(id: string, handler: ChatDiffRevealHandler) {
  return registerReveal(id, handler, revealHandlersByTabId, pendingRevealByTabId)
}
export function registerSubagentDiffRevealHandler(
  id: string,
  agent: string,
  handler: ChatDiffRevealHandler
) {
  return registerReveal(`${id}\0${agent}`, handler, subagentRevealHandlers, pendingSubagentReveal)
}
export function dispatchChatDiffReveal(id: string, target: NativeChatDiffTarget, turnKey?: string) {
  const handler = revealHandlersByTabId.get(id)
  if (handler) {
    handler(target, turnKey)
  } else {
    pendingRevealByTabId.set(id, { target, turnKey })
  }
}
export function dispatchSubagentDiffReveal(
  id: string,
  agent: string,
  target: NativeChatDiffTarget
) {
  const key = `${id}\0${agent}`
  const handler = subagentRevealHandlers.get(key)
  if (handler) {
    handler(target)
  } else {
    pendingSubagentReveal.set(key, { target })
  }
}
