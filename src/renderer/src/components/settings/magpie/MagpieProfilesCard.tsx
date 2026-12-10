import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import type { MagpieProfileSummary } from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { SettingsGroup } from '../section-layout/SettingsGroup'

const PROFILE_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

type MagpieProfilesCardProps = {
  profiles: MagpieProfileSummary[] | null
  loading: boolean
  error: string | null
  busyKey: string | null
  onSave: (name: string) => void
  onApply: (name: string) => void
  onDelete: (name: string) => void
}

export function MagpieProfilesCard({
  profiles,
  loading,
  error,
  busyKey,
  onSave,
  onApply,
  onDelete
}: MagpieProfilesCardProps): React.JSX.Element {
  const t = useTranslate()
  const [name, setName] = useState('')
  const trimmedName = name.trim()
  const saving = busyKey === 'save'

  const submitSave = (): void => {
    if (!PROFILE_NAME_PATTERN.test(trimmedName)) {
      toast.error(
        t(
          'settings.magpie.profiles.invalidName',
          'Use 1-64 letters, digits, dots, underscores, or dashes; start with a letter or digit.'
        )
      )
      return
    }
    setName('')
    onSave(trimmedName)
  }

  return (
    <SettingsGroup
      title={t('settings.magpie.profiles.title', 'Routing profiles')}
      description={t(
        'settings.magpie.profiles.description',
        'Snapshot every agent routing choice by name, then reapply it later.'
      )}
    >
      <div className="space-y-3 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={name}
            disabled={saving}
            density="compact"
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                submitSave()
              }
            }}
            placeholder={t('settings.magpie.profiles.namePlaceholder', 'Profile name')}
            className="w-52"
            aria-label={t('settings.magpie.profiles.namePlaceholder', 'Profile name')}
          />
          <Button size="sm" disabled={saving || trimmedName.length === 0} onClick={submitSave}>
            {saving
              ? t('settings.magpie.profiles.saving', 'Saving...')
              : t('settings.magpie.profiles.saveCurrent', 'Save current routing')}
          </Button>
        </div>
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : loading && !profiles ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.profiles.loading', 'Loading profiles...')}
          </p>
        ) : !profiles || profiles.length === 0 ? (
          <p className="text-muted-foreground">
            {t(
              'settings.magpie.profiles.empty',
              'No profiles yet. Save the current routing to create one.'
            )}
          </p>
        ) : (
          <div className="divide-y divide-border/50">
            {profiles.map((profile) => {
              const applying = busyKey === `use:${profile.name}`
              const deleting = busyKey === `delete:${profile.name}`
              const busy = applying || deleting
              return (
                <div
                  key={profile.name}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-medium">{profile.name}</span>
                      <Badge variant="secondary">
                        {t('settings.magpie.profiles.agentCount', '{{count}} agents', {
                          count: profile.agents.length + profile.extraAgents
                        })}
                      </Badge>
                      {profile.libraryServers > 0 ? (
                        <Badge variant="outline">
                          {t('settings.magpie.profiles.libraryCount', '{{count}} library servers', {
                            count: profile.libraryServers
                          })}
                        </Badge>
                      ) : null}
                    </div>
                    {profile.summary ? (
                      <div className="max-w-xl truncate font-mono text-[11px] text-muted-foreground">
                        {profile.summary}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => onApply(profile.name)}
                    >
                      {applying
                        ? t('settings.magpie.profiles.applying', 'Applying...')
                        : t('settings.magpie.profiles.apply', 'Apply')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => onDelete(profile.name)}
                    >
                      {deleting
                        ? t('settings.magpie.profiles.deleting', 'Deleting...')
                        : t('settings.magpie.profiles.delete', 'Delete')}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </SettingsGroup>
  )
}
