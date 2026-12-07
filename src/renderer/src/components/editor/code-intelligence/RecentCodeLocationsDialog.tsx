import { useCallback, useEffect, useRef, useState } from 'react'
import { FileCode2 } from 'lucide-react'
import {
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Toggle } from '@/components/ui/toggle'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import type { RecentCodeLocationRequest } from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { onRuntimeEnvironmentRevisionsPublished } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'

export function RecentCodeLocationsDialog({ request }: { request: RecentCodeLocationRequest }) {
  const t = useTranslate()
  const [editedOnly, setEditedOnly] = useState(false)
  const [missing, setMissing] = useState(false)
  const navigated = useRef(false)
  const locations = editedOnly ? request.edits : request.visits
  const close = useCallback(() => {
    useCodeIntelligenceStore.setState((state) =>
      state.recentLocationRequest === request ? { recentLocationRequest: null } : state
    )
  }, [request])

  useEffect(() => {
    const retire = () => {
      if (!request.isCurrent()) {
        close()
      }
    }
    const stopPairing = onRuntimeEnvironmentRevisionsPublished(retire)
    const stopWorkspace = useAppStore.subscribe(retire)
    retire()
    return () => {
      stopWorkspace()
      stopPairing()
    }
  }, [request, close])

  const title = t('ideRecentLocations.title', 'Recent Locations')
  const filter = t('ideRecentLocations.filter', 'Filter recent locations…')
  return (
    <CommandDialog
      open
      title={title}
      description={t(
        'ideRecentLocations.description',
        'Return to a line you visited or edited in this workspace.'
      )}
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        if (!navigated.current) {
          request.restoreFocus()
        }
      }}
    >
      <CommandInput
        placeholder={filter}
        aria-label={filter}
        className="min-w-0 flex-1"
        trailing={
          <Toggle
            variant="chip"
            size="xs"
            className="ms-2"
            pressed={editedOnly}
            onPressedChange={setEditedOnly}
          >
            {t('ideRecentLocations.editedOnly', 'Edited only')}
          </Toggle>
        }
      />
      {missing && (
        <p role="status" className="px-3 py-1 text-xs text-muted-foreground">
          {t(
            'ideRecentLocations.unavailable',
            'This location changed. Open Recent Locations again.'
          )}
        </p>
      )}
      <CommandList className="m-1.5">
        <CommandEmpty>
          {locations.length
            ? t('ideRecentLocations.noMatches', 'No matching locations.')
            : editedOnly
              ? t('ideRecentLocations.noEdits', 'No recent edits in this workspace.')
              : t('ideRecentLocations.empty', 'No recent locations in this workspace.')}
        </CommandEmpty>
        {locations.map((location) => {
          const position = `${location.line}:${location.column}`
          return (
            <CommandItem
              key={location.id}
              selection="palette"
              value={String(location.id)}
              keywords={[location.relativePath, location.preview, position]}
              onSelect={() => {
                navigated.current = request.open(location)
                if (navigated.current) {
                  close()
                } else {
                  setMissing(true)
                }
              }}
            >
              <FileCode2 className="shrink-0 text-muted-foreground" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex min-w-0 items-center gap-2 font-mono text-xs">
                  <span className="truncate">{location.relativePath}</span>
                  <span className="shrink-0 text-muted-foreground">{position}</span>
                </span>
                {location.preview && (
                  <span className="truncate font-mono text-xs text-muted-foreground">
                    {location.preview}
                  </span>
                )}
              </span>
            </CommandItem>
          )
        })}
      </CommandList>
    </CommandDialog>
  )
}
