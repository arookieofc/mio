import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { CustomPet } from '../../../../shared/pets/pet-types'
import {
  CUSTOM_PET_DEFAULT_LABEL,
  PET_BUNDLE_DEFAULT_LABEL,
  PET_IMPORT_FAILURE_COPY as EN,
  type PetImportFailure,
  type PetImportFailureCode
} from '../../../../shared/pets/pet-import-failure-copy'

type Values = {
  text: (name: string) => string | null
  count: (name: string) => number | null
}

function isPetImportFailureCode(code: unknown): code is PetImportFailureCode {
  return typeof code === 'string' && Object.hasOwn(EN, code)
}

type Copy = Record<PetImportFailureCode, (values: Values) => string | null>

function isCopy(copy: Record<string, Copy[PetImportFailureCode]>): copy is Copy {
  return Object.keys(EN).every((code) => typeof copy[code] === 'function')
}

const TEXT_PARAMS = new Set(['size', 'name', 'detail'])

// null = required values missing; caller shows main's English `error`.
const copy = Object.fromEntries(
  Object.keys(EN)
    .filter(isPetImportFailureCode)
    .map((code) => [
      code,
      (values: Values) => {
        const fallback = EN[code]
        const names = [...fallback.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1])
        if (names.length === 0) {
          return translate(`pet.importErrors.${code}`, fallback)
        }
        const params: Record<string, string | number> = {}
        for (const name of names) {
          const value = TEXT_PARAMS.has(name) ? values.text(name) : values.count(name)
          if (value === null) {
            return null
          }
          params[name] = value
        }
        return translate(`pet.importErrors.${code}`, fallback, params)
      }
    ])
)

if (!isCopy(copy)) {
  throw new Error('Pet import error copy is incomplete.')
}

const COPY: Copy = copy

/** Unknown or uncoded failures show main's English text. */
export function petImportFailureText(failure: PetImportFailure): string {
  if (!isPetImportFailureCode(failure.errorCode)) {
    return failure.error
  }
  const params = failure.errorParams ?? {}
  const read = (name: string): unknown => (Object.hasOwn(params, name) ? params[name] : undefined)
  return (
    COPY[failure.errorCode]({
      text: (name) => {
        const value = name === 'detail' ? failure.errorDetail : read(name)
        return typeof value === 'string' ? value : null
      },
      count: (name) => {
        const value = read(name)
        return typeof value === 'number' && Number.isFinite(value) ? value : null
      }
    }) ?? failure.error
  )
}

/** Default names are stored in English; show them in the UI language. */
export function customPetLabel(
  pet: Pick<CustomPet, 'label' | 'kind'>,
  t: Translate = translate
): string {
  if (pet.kind === 'bundle') {
    return pet.label === PET_BUNDLE_DEFAULT_LABEL
      ? t('pet.defaultLabels.bundle', PET_BUNDLE_DEFAULT_LABEL)
      : pet.label
  }
  return pet.label === CUSTOM_PET_DEFAULT_LABEL
    ? t('pet.defaultLabels.image', CUSTOM_PET_DEFAULT_LABEL)
    : pet.label
}
