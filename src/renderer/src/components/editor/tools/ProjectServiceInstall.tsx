import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  ProjectToolCatalog,
  ServiceInstallMethod
} from '../../../../../shared/rpc-contract/editor/openidea-tools'

export function ProjectServiceInstall({
  catalog,
  disabled,
  install
}: {
  catalog: Extract<ProjectToolCatalog, { kind: 'service' }>
  disabled: boolean
  install: (method: ServiceInstallMethod) => void
}) {
  const t = useTranslate()
  if (!catalog.canInstall) {
    return (
      <p className="text-sm">
        {t(
          'ideTools.serviceOverride',
          'Check the IDE executable configured on this host in ORCA_OPENIDEA_SERVER.'
        )}
      </p>
    )
  }
  const buildHint = t(
    'ideTools.buildService',
    'Build the IDE service on this host with Git, Rust 1.96 or later, Cargo and a native build toolchain. You can close this dialog during the build.'
  )
  const hints = {
    local: t(
      'ideTools.prebuildLocal',
      'Install the prebuilt IDE service from the package directory configured on this host.'
    ),
    release: t(
      'ideTools.prebuildRelease',
      'Download the prebuilt IDE service for this host from the Mio release.'
    )
  }
  return (
    <>
      <p className="text-sm">{catalog.prebuild ? hints[catalog.prebuild] : buildHint}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={disabled}
          onClick={() => install(catalog.prebuild ? 'prebuilt' : 'source')}
        >
          {t('ideTools.installService', 'Install IDE service')}
        </Button>
        {catalog.prebuild && (
          <Button
            size="sm"
            variant="outline"
            title={buildHint}
            disabled={disabled}
            onClick={() => install('source')}
          >
            {t('ideTools.buildFromSource', 'Build from source')}
          </Button>
        )}
      </div>
    </>
  )
}
