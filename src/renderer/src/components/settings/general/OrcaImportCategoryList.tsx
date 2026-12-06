import type React from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import type {
  OrcaImportAppliedCounts,
  OrcaImportCategory,
  OrcaImportPreview,
  OrcaImportSelection
} from '../../../../../shared/orca-import/orca-import-types'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { Checkbox } from '@/components/ui/checkbox'

export function buildDefaultOrcaSelection(preview: OrcaImportPreview): OrcaImportSelection {
  return {
    settings: preview.available.settings,
    ui: preview.available.ui,
    keybindings: preview.available.keybindings,
    workspaces: preview.available.workspaces,
    sshTargets: preview.available.sshTargets
  }
}

export async function rehydrateAppAfterOrcaImport(applied: OrcaImportAppliedCounts): Promise<void> {
  const store = useAppStore.getState()
  if (applied.settingsApplied) {
    await store.fetchSettings()
  }
  if (applied.uiApplied) {
    store.hydratePersistedUI(await window.api.ui.get(), 'sync')
  }
  if (applied.keybindingsApplied) {
    await store.reloadKeybindings()
  }
  if (
    applied.reposImported > 0 ||
    applied.folderWorkspacesImported > 0 ||
    applied.projectGroupsImported > 0 ||
    applied.worktreeMetaImported > 0 ||
    applied.sshTargetsImported > 0
  ) {
    await store.fetchReposForAllHosts()
  }
}

type CategoryRowProps = {
  id: string
  checked: boolean
  available: boolean
  label: string
  detail: string
  disabled: boolean
  onToggle: () => void
}

function OrcaCategoryOption({
  id,
  checked,
  available,
  label,
  detail,
  disabled,
  onToggle
}: CategoryRowProps): React.JSX.Element {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border/60 bg-background/60 px-3 py-2 text-sm transition-colors hover:bg-accent/40 has-[[data-disabled]]:cursor-not-allowed has-[[data-disabled]]:opacity-60"
    >
      <Checkbox
        id={id}
        checked={checked && available}
        disabled={disabled || !available}
        onCheckedChange={onToggle}
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="font-medium leading-5 text-foreground">{label}</div>
        <div className="text-xs text-muted-foreground">{detail}</div>
      </div>
    </label>
  )
}

export function OrcaImportCategoryGrid({
  preview,
  selection,
  disabled,
  onToggle
}: {
  preview: OrcaImportPreview
  selection: OrcaImportSelection
  disabled: boolean
  onToggle: (category: OrcaImportCategory) => void
}): React.JSX.Element {
  const t = useTranslate()
  const noDataLabel = t('settings.orcaImport.notAvailableItem', 'Not found')

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <OrcaCategoryOption
        id="orca-import-settings"
        checked={selection.settings}
        available={preview.available.settings}
        disabled={disabled}
        onToggle={() => onToggle('settings')}
        label={t('settings.orcaImport.categorySettings', 'Global settings')}
        detail={
          preview.available.settings
            ? t(
                'settings.orcaImport.categorySettingsDetail',
                'Preferences, theme, shell and agent options'
              )
            : noDataLabel
        }
      />
      <OrcaCategoryOption
        id="orca-import-ui"
        checked={selection.ui}
        available={preview.available.ui}
        disabled={disabled}
        onToggle={() => onToggle('ui')}
        label={t('settings.orcaImport.categoryUi', 'Interface layout & filters')}
        detail={
          preview.available.ui
            ? t(
                'settings.orcaImport.categoryUiDetail',
                'Sidebar widths, grouping, sorting and display flags'
              )
            : noDataLabel
        }
      />
      <OrcaCategoryOption
        id="orca-import-keybindings"
        checked={selection.keybindings}
        available={preview.available.keybindings}
        disabled={disabled}
        onToggle={() => onToggle('keybindings')}
        label={t('settings.orcaImport.categoryKeybindings', 'Keyboard shortcuts')}
        detail={
          preview.available.keybindings
            ? t(
                'settings.orcaImport.categoryKeybindingsDetail',
                '{{overrides}} custom binding(s)',
                { overrides: preview.available.keybindingOverrideCount }
              )
            : noDataLabel
        }
      />
      <OrcaCategoryOption
        id="orca-import-workspaces"
        checked={selection.workspaces}
        available={preview.available.workspaces}
        disabled={disabled}
        onToggle={() => onToggle('workspaces')}
        label={t('settings.orcaImport.categoryWorkspaces', 'Projects & workspaces')}
        detail={
          preview.available.workspaces
            ? t(
                'settings.orcaImport.categoryWorkspacesDetail',
                '{{repos}} repositories, {{folders}} folders, {{groups}} groups',
                {
                  repos: preview.available.repoCount,
                  folders: preview.available.folderWorkspaceCount,
                  groups: preview.available.projectGroupCount
                }
              )
            : noDataLabel
        }
      />
      <OrcaCategoryOption
        id="orca-import-ssh"
        checked={selection.sshTargets}
        available={preview.available.sshTargets}
        disabled={disabled}
        onToggle={() => onToggle('sshTargets')}
        label={t('settings.orcaImport.categorySsh', 'SSH targets')}
        detail={
          preview.available.sshTargets
            ? t('settings.orcaImport.categorySshDetail', '{{targets}} saved host(s)', {
                targets: preview.available.sshTargetCount
              })
            : noDataLabel
        }
      />
    </div>
  )
}

export function OrcaImportStatusMessages({
  errorMessage,
  appliedSummary
}: {
  errorMessage: string | null
  appliedSummary: OrcaImportAppliedCounts | null
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <>
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {appliedSummary ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-foreground"
        >
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            {t(
              'settings.orcaImport.appliedSummary',
              'Imported from Orca ({{repos}} new repositories, {{folders}} new folders, {{groups}} new groups, {{targets}} new SSH hosts, {{overrides}} shortcut overrides).',
              {
                repos: appliedSummary.reposImported,
                folders: appliedSummary.folderWorkspacesImported,
                groups: appliedSummary.projectGroupsImported,
                targets: appliedSummary.sshTargetsImported,
                overrides: appliedSummary.keybindingOverrideCount
              }
            )}
          </span>
        </div>
      ) : null}
    </>
  )
}
