import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { useTranslate } from '@/i18n/use-translate'
import type {
  OpenIdeaSignatureInput,
  OpenIdeaSignatureParameter
} from '../../../../../shared/rpc-contract/editor/openidea-change-signature'

type Row = OpenIdeaSignatureParameter & { id: string }
export type SignatureForm = Omit<OpenIdeaSignatureInput, 'parameters'> & { parameters: Row[] }

export function ChangeSignatureFields({
  form,
  throwsTypes,
  disabled,
  onChange
}: {
  form: SignatureForm
  throwsTypes: string[]
  disabled: boolean
  onChange: (form: SignatureForm) => void
}) {
  const t = useTranslate()
  const { modifier, returnType, methodName, parameters, delegate } = form
  const setRows = (rows: Row[]) => onChange({ ...form, parameters: rows })
  const changeRow = (id: string, patch: Partial<OpenIdeaSignatureParameter>) =>
    setRows(parameters.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  function move(index: number, delta: number) {
    const rows = [...parameters]
    const other = index + delta
    const row = rows[index]
    rows[index] = rows[other]
    rows[other] = row
    setRows(rows)
  }
  const visibility = t('ideChangeSignature.visibility', 'Visibility')
  const typeLabel = t('ideChangeSignature.parameterType', 'Parameter type')
  const nameLabel = t('ideChangeSignature.parameterName', 'Parameter name')
  const defaultLabel = t('ideChangeSignature.defaultValue', 'Default for existing calls')
  const head = [modifier, returnType, methodName].filter(Boolean).join(' ')
  const args = parameters.map(({ type, name }) => [type, name].filter(Boolean).join(' ')).join(', ')
  const throwsClause = throwsTypes.length ? ` throws ${throwsTypes.join(', ')}` : ''
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="space-y-1 text-xs">
          <span>{visibility}</span>
          <Select
            value={modifier || 'package'}
            disabled={disabled}
            onValueChange={(value: OpenIdeaSignatureInput['modifier'] | 'package') =>
              onChange({ ...form, modifier: value === 'package' ? '' : value })
            }
          >
            <SelectTrigger aria-label={visibility} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(['public', 'protected', 'private'] as const).map((value) => (
                <SelectItem key={value} value={value}>
                  <code>{value}</code>
                </SelectItem>
              ))}
              <SelectItem value="package">
                {t('ideChangeSignature.package', 'Package-private')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <label className="block space-y-1 text-xs">
          <span>{t('ideChangeSignature.returnType', 'Return type')}</span>
          <Input
            variant="code"
            value={returnType}
            maxLength={1024}
            onChange={(event) => onChange({ ...form, returnType: event.target.value })}
          />
        </label>
        <label className="col-span-2 block space-y-1 text-xs sm:col-span-1">
          <span>{t('ideChangeSignature.method', 'Method name')}</span>
          <Input
            variant="code"
            value={methodName}
            maxLength={256}
            onChange={(event) => onChange({ ...form, methodName: event.target.value })}
          />
        </label>
      </div>
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium">
            {t('ideChangeSignature.parameters', 'Parameters')}
          </h3>
          <Button
            size="sm"
            variant="outline"
            disabled={parameters.length >= 255}
            onClick={() =>
              setRows([
                ...parameters,
                { id: createBrowserUuid(), type: '', name: '', defaultValue: '', originalIndex: -1 }
              ])
            }
          >
            <Plus aria-hidden="true" />
            {t('ideChangeSignature.add', 'Add parameter')}
          </Button>
        </div>
        {parameters.map((row, index) => {
          const up = t('ideChangeSignature.up', 'Move parameter {{index}} up', { index: index + 1 })
          const down = t('ideChangeSignature.down', 'Move parameter {{index}} down', {
            index: index + 1
          })
          const remove = t('ideChangeSignature.remove', 'Remove parameter {{index}}', {
            index: index + 1
          })
          return (
            <div
              key={row.id}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 border-t border-border pt-2"
            >
              <label className="block space-y-1 text-xs">
                <span>{typeLabel}</span>
                <Input
                  variant="code"
                  value={row.type}
                  maxLength={1024}
                  onChange={(event) => changeRow(row.id, { type: event.target.value })}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span>{nameLabel}</span>
                <Input
                  variant="code"
                  value={row.name}
                  maxLength={256}
                  onChange={(event) => changeRow(row.id, { name: event.target.value })}
                />
              </label>
              {row.originalIndex === -1 && (
                <label className="col-span-3 block space-y-1 text-xs">
                  <span>{defaultLabel}</span>
                  <Input
                    variant="code"
                    value={row.defaultValue}
                    maxLength={2048}
                    onChange={(event) => changeRow(row.id, { defaultValue: event.target.value })}
                  />
                </label>
              )}
              <div className="col-start-3 row-start-1 flex self-end">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={up}
                  title={up}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp aria-hidden="true" />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={down}
                  title={down}
                  disabled={index === parameters.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown aria-hidden="true" />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={remove}
                  title={remove}
                  onClick={() => setRows(parameters.filter(({ id }) => id !== row.id))}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </div>
          )
        })}
      </section>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={delegate}
          onCheckedChange={(checked) => onChange({ ...form, delegate: checked === true })}
        />
        {t('ideChangeSignature.delegate', 'Keep the original signature as a delegate')}
      </label>
      <pre className="whitespace-pre-wrap break-words rounded-md bg-muted p-2 font-mono text-xs">
        {`${head}(${args})${throwsClause}`}
      </pre>
    </fieldset>
  )
}
