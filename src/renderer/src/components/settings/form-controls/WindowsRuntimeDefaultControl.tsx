import type { GlobalWindowsRuntimeDefault } from '../../../../../shared/execution-host/project-runtime-preference'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'
import { SettingsSegmentedControl } from './SettingsFormControls'

const NO_DISTRO_VALUE = '__select_wsl_distro__'

export function WindowsRuntimeDefaultControl({
  runtime,
  onChange,
  wslAvailable,
  wslDistros,
  wslCapabilitiesLoading,
  label,
  windowsLabel,
  wslLabel,
  selectDistroLabel,
  distroPlaceholder = selectDistroLabel
}: {
  runtime: GlobalWindowsRuntimeDefault
  onChange: (runtime: GlobalWindowsRuntimeDefault) => void
  wslAvailable: boolean
  wslDistros: readonly string[]
  wslCapabilitiesLoading: boolean
  label: string
  windowsLabel: string
  wslLabel: string
  selectDistroLabel: string
  distroPlaceholder?: string
}): React.JSX.Element {
  const savedDistro = runtime.kind === 'wsl' ? runtime.distro : null
  const nextWslDistro = savedDistro?.trim() || wslDistros.find((distro) => distro.trim().length > 0)
  const distroOptions =
    savedDistro && !wslDistros.includes(savedDistro) ? [savedDistro, ...wslDistros] : wslDistros
  const wslDisabled = wslCapabilitiesLoading || !wslAvailable

  return (
    <div className="flex w-52 flex-col items-stretch gap-2">
      <SettingsSegmentedControl<GlobalWindowsRuntimeDefault['kind']>
        ariaLabel={label}
        value={runtime.kind}
        onChange={(kind) => {
          if (kind === 'windows-host') {
            onChange({ kind })
          } else if (nextWslDistro) {
            onChange({ kind, distro: nextWslDistro })
          }
        }}
        equalWidth
        options={[
          { value: 'windows-host', label: windowsLabel },
          { value: 'wsl', label: wslLabel, disabled: wslDisabled || !nextWslDistro }
        ]}
      />
      {runtime.kind === 'wsl' ? (
        <Select
          value={savedDistro ?? NO_DISTRO_VALUE}
          onValueChange={(distro) => {
            if (distro !== NO_DISTRO_VALUE) {
              onChange({ kind: 'wsl', distro })
            }
          }}
          disabled={wslDisabled}
        >
          <SelectTrigger size="sm" className="w-full min-w-52">
            <SelectValue placeholder={distroPlaceholder} />
          </SelectTrigger>
          <SelectContent>
            {!savedDistro ? (
              <SelectItem value={NO_DISTRO_VALUE}>{selectDistroLabel}</SelectItem>
            ) : null}
            {distroOptions.map((distro) => (
              <SelectItem key={distro} value={distro}>
                {distro}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
    </div>
  )
}
