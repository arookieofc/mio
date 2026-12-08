import { useCallback, useEffect, useRef, useState } from 'react'
import type { BotShareCandidateSummary } from '../../../../../shared/bots/bot-package'
import {
  createBotShareCandidateBuildHook,
  type BotShareCandidateBuildState,
  type BotShareCandidateSource,
  type PrepareBotShareCandidate
} from '../../../../../shared/bots/use-bot-share-candidate-build'
import { type BotRef, useStableBotRef } from '@/lib/bot-hosts'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { prepareBotShare, settleBotShare } from './bot-share-rpc'

export type BotShareCandidateState = BotShareCandidateBuildState<BotShareCandidateSummary>

const useCandidateBuild = createBotShareCandidateBuildHook({
  useCallback,
  useEffect,
  useRef,
  useState
})

export function useBotShareCandidate(
  listed: BotRef,
  startFrom: BotShareCandidateSource
): BotShareCandidateState {
  const bot = useStableBotRef(listed)
  const prepare = useCallback<PrepareBotShareCandidate<BotShareCandidateSummary>>(
    (selection, options) => settleBotShare(prepareBotShare(bot, selection, options)),
    [bot]
  )
  return useCandidateBuild(prepare, startFrom, createNonSecureContextUuid, true)
}
