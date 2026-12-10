import type * as React from 'react'
import type { BotSharePicks } from './bot-share-picks'

type Selection = BotSharePicks['selection']
export type BotShareCandidateSource = 'last' | 'defaults' | 'local'

export type BotShareCandidateBuildState<Candidate> = {
  candidate: Candidate | null
  selection: Selection
  note: string
  setNote: (note: string) => void
  /** The candidate was built with the picks on screen and can be published. */
  committed: boolean
  building: boolean
  error: string | null
  /** A publish retry refreshes the skills listing and carries its own note. */
  select: (change: Partial<Selection>, fresh?: { setupNote: string }) => Promise<Candidate | null>
  rebuild: () => void
}

type PrepareOptions = {
  skillsSession: string
  setupNote?: string
  last?: true
  localOnly?: true
  reuseSkills?: true
}

export type PrepareBotShareCandidate<Candidate> = (
  selection: Selection,
  options: PrepareOptions
) => Promise<
  { ok: true; value: { candidate: Candidate; last?: BotSharePicks } } | { ok: false; error: string }
>

export function createBotShareCandidateBuildHook({
  useCallback,
  useEffect,
  useRef,
  useState
}: Pick<typeof React, 'useCallback' | 'useEffect' | 'useRef' | 'useState'>) {
  return function useBotShareCandidateBuild<Candidate>(
    prepare: PrepareBotShareCandidate<Candidate> | null,
    startFrom: BotShareCandidateSource,
    createSkillsSession: () => string,
    useFirstLinkRead: boolean
  ): BotShareCandidateBuildState<Candidate> {
    const [built, setBuilt] = useState<{ candidate: Candidate; selection: Selection } | null>(null)
    const [selection, setSelection] = useState<Selection>({})
    const [note, setNoteState] = useState('')
    const noteRef = useRef('')
    const noteEdited = useRef(false)
    const [building, setBuilding] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const generation = useRef(0)
    const [skillsSession] = useState(createSkillsSession)

    const setNote = useCallback((next: string) => {
      noteRef.current = next
      setNoteState(next)
    }, [])

    const build = useCallback(
      async (
        next: Selection,
        source: BotShareCandidateSource,
        setupNote?: string,
        reuseSkills = false
      ) => {
        if (!prepare) {
          return null
        }
        const current = ++generation.current
        setBuilding(true)
        setError(null)
        const result = await prepare(
          next,
          source === 'last'
            ? { last: true, skillsSession }
            : {
                setupNote: setupNote ?? noteRef.current,
                skillsSession,
                ...(source === 'local' ? { localOnly: true } : {}),
                ...(reuseSkills ? { reuseSkills: true } : {})
              }
        )
        if (generation.current !== current) {
          return null
        }
        setBuilding(false)
        if (!result.ok) {
          setError(result.error)
          return null
        }
        const { candidate, last } = result.value
        const picked = last?.selection ?? next
        if (last) {
          setSelection(picked)
          if (!noteEdited.current) {
            setNote(last.setupNote)
          }
        }
        setBuilt({ candidate, selection: picked })
        return candidate
      },
      [prepare, setNote, skillsSession]
    )

    const [begin, setBegin] = useState(startFrom)
    const [hasReadLink, setHasReadLink] = useState(startFrom !== 'local')
    const canReadLink = useFirstLinkRead
      ? !hasReadLink && startFrom !== 'local'
      : begin === 'local' && startFrom === 'last'
    if (canReadLink) {
      if (useFirstLinkRead) {
        setHasReadLink(true)
      }
      if (startFrom === 'last' && Object.keys(selection).length === 0) {
        setBegin('last')
        setBuilt(null)
        if (useFirstLinkRead) {
          setBuilding(true)
          setError(null)
        }
      }
    }
    useEffect(() => {
      void build({}, begin)
      return () => {
        generation.current += 1
      }
    }, [build, begin])

    const source = startFrom === 'local' ? 'local' : 'defaults'
    return {
      candidate: built?.candidate ?? null,
      selection,
      note,
      setNote: (next) => {
        noteEdited.current = true
        setNote(next)
      },
      committed:
        built !== null &&
        !building &&
        !error &&
        JSON.stringify(built.selection) === JSON.stringify(selection),
      building,
      error,
      select: (change, fresh) => {
        const next = { ...selection, ...change }
        setSelection(next)
        return fresh ? build(next, source, fresh.setupNote) : build(next, source, undefined, true)
      },
      rebuild: () => void build(selection, !built && begin === 'last' ? 'last' : source)
    }
  }
}
