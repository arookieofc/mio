import type React from 'react'
import { useCallback, useEffect, useState } from 'react'
import { FolderOpen, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import type {
  OrcaImportAppliedCounts,
  OrcaImportCategory,
  OrcaImportPreview,
  OrcaImportSelection
} from '../../../../../shared/orca-import/orca-import-types'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { getGeneralOrcaImportSearchEntries } from './orca-import-search'
import {
  buildDefaultOrcaSelection,
  OrcaImportCategoryGrid,
  OrcaImportStatusMessages,
  rehydrateAppAfterOrcaImport
} from './OrcaImportCategoryList'

type InspectOrcaImportFn = NonNullable<Window['api']['settings']['inspectOrcaImport']>
type ApplyOrcaImportFn = NonNullable<Window['api']['settings']['applyOrcaImport']>

// Module-level async helpers keep try/finally outside the React component for React Compiler compatibility.
async function runOrcaImportPreview(params: {
  inspectApi: InspectOrcaImportFn | undefined
  args?: { sourceDir?: string; profileId?: string }
  mountedRef: React.RefObject<boolean>
  setInspecting: (value: boolean) => void
  setErrorMessage: (value: string | null) => void
  setPreview: (value: OrcaImportPreview) => void
  setSelection: (value: OrcaImportSelection) => void
}): Promise<void> {
  const { inspectApi, args, mountedRef, setInspecting, setErrorMessage, setPreview, setSelection } =
    params
  if (!inspectApi) {
    if (mountedRef.current) {
      setInspecting(false)
    }
    return
  }
  setInspecting(true)
  setErrorMessage(null)
  try {
    const result = await inspectApi(args)
    if (!mountedRef.current) {
      return
    }
    setPreview(result)
    setSelection(buildDefaultOrcaSelection(result))
    if (result.error) {
      setErrorMessage(result.error)
    }
  } catch (error) {
    if (mountedRef.current) {
      setErrorMessage(error instanceof Error ? error.message : String(error))
    }
  } finally {
    if (mountedRef.current) {
      setInspecting(false)
    }
  }
}

async function runOrcaImportApply(params: {
  preview: OrcaImportPreview
  selection: OrcaImportSelection
  applyApi: ApplyOrcaImportFn
  inspectApi: InspectOrcaImportFn
  mountedRef: React.RefObject<boolean>
  importFailedMessage: string
  importSuccessToastMessage: string
  setImporting: (value: boolean) => void
  setErrorMessage: (value: string | null) => void
  setAppliedSummary: (value: OrcaImportAppliedCounts | null) => void
  setPreview: (value: OrcaImportPreview) => void
}): Promise<void> {
  const {
    preview,
    selection,
    applyApi,
    inspectApi,
    mountedRef,
    importFailedMessage,
    importSuccessToastMessage,
    setImporting,
    setErrorMessage,
    setAppliedSummary,
    setPreview
  } = params
  setImporting(true)
  setErrorMessage(null)
  setAppliedSummary(null)
  try {
    const result = await applyApi({
      ...(preview.isCustomSourceDir ? { sourceDir: preview.sourceDir } : {}),
      ...(preview.selectedProfileId ? { profileId: preview.selectedProfileId } : {}),
      categories: selection
    })
    if (!result.ok) {
      if (mountedRef.current) {
        setErrorMessage(result.error ?? importFailedMessage)
      }
      return
    }
    await rehydrateAppAfterOrcaImport(result.applied)
    if (!mountedRef.current) {
      return
    }
    setAppliedSummary(result.applied)
    toast.success(importSuccessToastMessage)
    const refreshed = await inspectApi({
      ...(preview.isCustomSourceDir ? { sourceDir: preview.sourceDir } : {}),
      ...(preview.selectedProfileId ? { profileId: preview.selectedProfileId } : {})
    })
    if (mountedRef.current) {
      setPreview(refreshed)
    }
  } catch (error) {
    if (mountedRef.current) {
      setErrorMessage(error instanceof Error ? error.message : String(error))
    }
  } finally {
    if (mountedRef.current) {
      setImporting(false)
    }
  }
}

export function OrcaImportSection(): React.JSX.Element | null {
  const t = useTranslate()
  const mountedRef = useMountedRef()
  const [preview, setPreview] = useState<OrcaImportPreview | null>(null)
  const [selection, setSelection] = useState<OrcaImportSelection>({
    settings: false,
    ui: false,
    keybindings: false,
    workspaces: false,
    sshTargets: false
  })
  const [inspecting, setInspecting] = useState(true)
  const [importing, setImporting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [appliedSummary, setAppliedSummary] = useState<OrcaImportAppliedCounts | null>(null)

  const inspectApi = window.api.settings.inspectOrcaImport
  const applyApi = window.api.settings.applyOrcaImport
  const searchEntry = getGeneralOrcaImportSearchEntries()[0]

  const loadPreview = useCallback(
    (args?: { sourceDir?: string; profileId?: string }) =>
      runOrcaImportPreview({
        inspectApi,
        args,
        mountedRef,
        setInspecting,
        setErrorMessage,
        setPreview,
        setSelection
      }),
    [inspectApi, mountedRef]
  )

  useEffect(() => {
    void loadPreview()
  }, [loadPreview])

  if (!inspectApi || !applyApi) {
    return null
  }

  const busy = inspecting || importing
  const toggleCategory = (category: OrcaImportCategory): void => {
    setSelection((prev) => ({ ...prev, [category]: !prev[category] }))
  }

  const handleChooseFolder = async (): Promise<void> => {
    const picked = await window.api.repos.pickFolder()
    if (!picked) {
      return
    }
    setAppliedSummary(null)
    await loadPreview({ sourceDir: picked })
  }

  const handleRefresh = (): void => {
    setAppliedSummary(null)
    void loadPreview({
      ...(preview?.isCustomSourceDir ? { sourceDir: preview.sourceDir } : {}),
      ...(preview?.selectedProfileId ? { profileId: preview.selectedProfileId } : {})
    })
  }

  const handleProfileChange = (profileId: string): void => {
    setAppliedSummary(null)
    void loadPreview({
      ...(preview?.isCustomSourceDir ? { sourceDir: preview.sourceDir } : {}),
      profileId
    })
  }

  const hasSelectedAvailableCategory = Boolean(
    preview?.found &&
    ((selection.settings && preview.available.settings) ||
      (selection.ui && preview.available.ui) ||
      (selection.keybindings && preview.available.keybindings) ||
      (selection.workspaces && preview.available.workspaces) ||
      (selection.sshTargets && preview.available.sshTargets))
  )

  const handleImport = async (): Promise<void> => {
    if (!preview?.found || !hasSelectedAvailableCategory) {
      return
    }
    await runOrcaImportApply({
      preview,
      selection,
      applyApi,
      inspectApi,
      mountedRef,
      importFailedMessage: t('settings.orcaImport.importFailed', 'Unable to import from Orca.'),
      importSuccessToastMessage: t(
        'settings.orcaImport.importSuccessToast',
        'Orca configuration imported'
      ),
      setImporting,
      setErrorMessage,
      setAppliedSummary,
      setPreview
    })
  }

  const sourcePathText = preview?.sourceDir ?? ''

  return (
    <SettingsGroup
      title={t('settings.orcaImport.groupTitle', 'Import')}
      description={t(
        'settings.orcaImport.groupDescription',
        'Bring configuration over from an existing Orca desktop installation.'
      )}
    >
      <SearchableSetting
        id="general-orca-import"
        title={searchEntry.title}
        description={searchEntry.description}
        keywords={searchEntry.keywords}
        className="space-y-4 py-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <Label>{t('settings.orcaImport.title', 'Import from Orca')}</Label>
            <p className="text-xs text-muted-foreground">
              {t(
                'settings.orcaImport.sourceDescription',
                'Reads local Orca configuration without modifying your Orca installation.'
              )}
            </p>
            {sourcePathText ? (
              <p
                className="truncate font-mono text-xs text-muted-foreground"
                title={sourcePathText}
              >
                {t('settings.orcaImport.sourceFolderValue', 'Folder: {{path}}', {
                  path: sourcePathText
                })}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void handleChooseFolder()}
            >
              <FolderOpen className="size-3.5" />
              {t('settings.orcaImport.chooseFolder', 'Choose folder')}
            </Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={handleRefresh}>
              <RefreshCw className={inspecting ? 'size-3.5 animate-spin' : 'size-3.5'} />
              {t('settings.orcaImport.refresh', 'Refresh')}
            </Button>
          </div>
        </div>

        {inspecting && !preview ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            <span>{t('settings.orcaImport.checking', 'Checking Orca data...')}</span>
          </div>
        ) : null}

        {preview && preview.profiles.length > 1 && preview.selectedProfileId ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Label htmlFor="orca-import-profile-select">
              {t('settings.orcaImport.profileLabel', 'Orca profile')}
            </Label>
            <Select
              value={preview.selectedProfileId}
              onValueChange={handleProfileChange}
              disabled={busy}
            >
              <SelectTrigger id="orca-import-profile-select" size="sm" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {preview.profiles.map((profile) => (
                  <SelectItem key={profile.id} value={profile.id}>
                    {profile.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {preview?.found ? (
          <div className="space-y-3">
            <OrcaImportCategoryGrid
              preview={preview}
              selection={selection}
              disabled={busy}
              onToggle={toggleCategory}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {t(
                  'settings.orcaImport.securityNote',
                  'Account tokens, sealed credentials and active runtime locks are skipped automatically.'
                )}
              </p>
              <Button
                size="sm"
                disabled={busy || !hasSelectedAvailableCategory}
                onClick={() => void handleImport()}
              >
                {importing ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {importing
                  ? t('settings.orcaImport.importing', 'Importing...')
                  : t('settings.orcaImport.importAction', 'Import from Orca')}
              </Button>
            </div>
          </div>
        ) : preview && !inspecting ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'settings.orcaImport.notFound',
              'No Orca configuration database or keybindings file was found at this location. Choose another folder if Orca data is stored elsewhere.'
            )}
          </p>
        ) : null}

        <OrcaImportStatusMessages errorMessage={errorMessage} appliedSummary={appliedSummary} />
      </SearchableSetting>
    </SettingsGroup>
  )
}
