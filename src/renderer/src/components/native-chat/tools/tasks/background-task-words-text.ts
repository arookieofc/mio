// Translate whole shared pieces with shared English fallbacks so desktop and mobile roster wording agree.

import { translate } from '@/i18n/i18n'
import {
  BACKGROUND_TASK_COPY as COPY,
  type BackgroundTaskCopyId,
  type BackgroundTaskCopyValues,
  type BackgroundTaskSay
} from '../../../../../../shared/agent-status/presentation/background-tasks/background-task-copy'

type Pieces = Record<BackgroundTaskCopyId, (values?: BackgroundTaskCopyValues) => string>

function isBackgroundTaskCopyId(id: string): id is BackgroundTaskCopyId {
  return Object.hasOwn(COPY, id)
}

function isPieces(copy: Record<string, Pieces[BackgroundTaskCopyId]>): copy is Pieces {
  return Object.keys(COPY).every((id) => typeof copy[id] === 'function')
}

const pieces = Object.fromEntries(
  Object.keys(COPY)
    .filter(isBackgroundTaskCopyId)
    .map((id) => [
      id,
      (values?: BackgroundTaskCopyValues) => {
        const fallback = COPY[id]
        if (typeof fallback === 'string') {
          return fallback.includes('{{')
            ? translate(`components.native-chat.backgroundTasks.${id}`, fallback, values)
            : translate(`components.native-chat.backgroundTasks.${id}`, fallback)
        }
        return translate(`components.native-chat.backgroundTasks.${id}`, fallback.other, {
          ...values,
          count: values?.count,
          defaultValue_one: fallback.one
        })
      }
    ])
)

if (!isPieces(pieces)) {
  throw new Error('Background task copy is incomplete.')
}

const PIECES: Pieces = pieces

export const sayBackgroundTaskTranslated: BackgroundTaskSay = (id, values) => PIECES[id](values)
