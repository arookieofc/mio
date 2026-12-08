import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { Loader2, Lock, LockOpen } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  ZCODE_PLAN_SITE_CONSOLE_URLS,
  type ZcodePlanSite
} from '../../../../../../shared/agent-accounts/usage-credentials/zcode-plan-sites'
import { useAppStore } from '../../../../store/index'
import { useNow } from '../../../../lib/window-activity/use-now'
import { Badge } from '../../../ui/badge'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { Label } from '../../../ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../ui/select'
import { SearchableSetting } from '../../section-layout/SearchableSetting'
import { collectZcodeUsageWindows, ZcodeUsageWindowView } from './zcode-plan-usage-windows'
import { useZcodePlanCredentials } from './use-zcode-plan-credentials'
import { ZcodeCliSetupSection } from '../../agents/launch/ZcodeCliSetupSection'
import { UnsealedCredentialNotice } from '../../../provider-accounts/UnsealedCredentialNotice'
import {
  usageCredentialAccessNotice,
  usageCredentialSealedElsewhere,
  usageCredentialUnreadableNotice,
  zcodePlanKeyDescription,
  type UsageCredentialHost
} from './usage-credential-host'
import type { UsageHostSettingsModel } from './use-usage-host-settings'
import {
  UsageAccountSection,
  UsageAccountStatusRow,
  UsageAccountRefreshButton,
  useUsageAccountRefresh
} from './UsageAccountSection'

const SEARCH_KEYWORDS = [
  'glm',
  'zai',
  'z.ai',
  'zhipu',
  'bigmodel',
  'coding plan',
  'usage',
  'rate limit',
  'zcode'
]

function siteLabel(site: ZcodePlanSite, t: Translate = translate): string {
  if (site === 'bigmodel') {
    return t(
      'auto.components.settings.ZcodePlanAccountsSection.site.bigmodel',
      'Zhipu · BigModel (open.bigmodel.cn)'
    )
  }
  return t('auto.components.settings.ZcodePlanAccountsSection.site.zai', 'Z.AI (z.ai)')
}

export function ZcodePlanAccountsSection({
  host,
  usageSettings
}: {
  host: UsageCredentialHost
  usageSettings: UsageHostSettingsModel
}): React.JSX.Element {
  const t = useTranslate()
  const refreshRateLimits = useAppStore((s) => s.refreshRateLimits)
  const storeZcodeUsage = useAppStore((s) => s.rateLimits.zcode)
  const hostLabel = host.label
  // This computer’s usage poll cannot describe another host’s plan.
  const zcodeUsage = hostLabel === null ? storeZcodeUsage : null
  const { status, access, apiKeyDraft, setApiKeyDraft, credentialBusy, saveApiKey, clearApiKey } =
    useZcodePlanCredentials(zcodeUsage?.updatedAt, host.owner)
  const now = useNow(60_000)

  const webClient = isWebClientLocation()
  const credentialEditable = !webClient && access === 'ready'
  const accessNotice = usageCredentialAccessNotice(host, access, t)
  const site =
    usageSettings.settings?.zcodePlanSite ?? (!webClient && hostLabel === null ? 'zai' : undefined)
  const siteEditable = credentialEditable && usageSettings.settings !== null
  const unreadableNotice = usageCredentialUnreadableNotice(host, status?.apiKeyUnreadable, t)
  const keyEditable =
    credentialEditable && !usageCredentialSealedElsewhere(host, status?.apiKeyUnreadable)
  const detailsUnavailable = webClient || status?.detailsUnavailable === true
  const consoleUrl = site ? ZCODE_PLAN_SITE_CONSOLE_URLS[site] : undefined
  const apiKeyConfigured = status?.apiKeyConfigured === true

  const handleSiteChange = (value: string): void => {
    if (!siteEditable || (value !== 'zai' && value !== 'bigmodel') || value === site) {
      return
    }
    // The host refreshes after this setting changes; avoid a duplicate request.
    void usageSettings.update({ zcodePlanSite: value })
  }

  const refresh = useUsageAccountRefresh(refreshRateLimits)

  const usage = zcodeUsage ?? null
  const usageWindows = collectZcodeUsageWindows(usage)
  const staleUsageError = usage?.status === 'error' ? (usage.error ?? null) : null

  return (
    <UsageAccountSection
      id="accounts-zcode"
      icon={<AgentIcon agent="zcode" size={16} />}
      title={t('auto.components.settings.ZcodePlanAccountsSection.title', 'GLM Coding Plan')}
      description={t(
        'auto.components.settings.ZcodePlanAccountsSection.subtitle',
        'Track Z.AI or Zhipu (BigModel) GLM Coding Plan usage in the status bar. Save the plan API key here — no ZCode CLI setup needed.'
      )}
      link={
        consoleUrl
          ? {
              href: consoleUrl,
              label: t(
                'auto.components.settings.ZcodePlanAccountsSection.consoleLink',
                'Get API key'
              )
            }
          : undefined
      }
    >
      <UsageAccountStatusRow
        active={apiKeyConfigured}
        className="min-w-0 flex-1 space-y-0.5"
        action={
          hostLabel === null ? (
            <UsageAccountRefreshButton
              {...refresh}
              label={t(
                'auto.components.settings.ZcodePlanAccountsSection.refreshUsage',
                'Refresh usage'
              )}
            />
          ) : null
        }
      >
        {accessNotice ? (
          <p className="text-xs font-medium">{accessNotice}</p>
        ) : detailsUnavailable ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'auto.components.settings.ZcodePlanAccountsSection.detailsUnavailable',
              'Plan credential details are only readable on the computer running Mio.'
            )}
          </p>
        ) : apiKeyConfigured ? (
          <>
            <p className="text-xs font-medium">
              {t(
                'auto.components.settings.ZcodePlanAccountsSection.keyStored',
                'API key saved · {{value0}}',
                { value0: siteLabel(site ?? 'zai', t) }
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {hostLabel === null
                ? t(
                    'auto.components.settings.ZcodePlanAccountsSection.keyStoredHelp',
                    'Stored locally and sent only to the selected site for usage refreshes. It takes priority over the ZCode CLI sign-in.'
                  )
                : t(
                    'auto.components.settings.ZcodePlanAccountsSection.keyStoredOnHostHelp',
                    'Stored on {{host}} and sent from there only to the selected site for usage refreshes. It takes priority over the ZCode CLI sign-in.',
                    { host: hostLabel }
                  )}
            </p>
          </>
        ) : status?.zcodeCliConfigured ? (
          <>
            <p className="text-xs font-medium">
              {t(
                'auto.components.settings.ZcodePlanAccountsSection.usingCli',
                'Using the ZCode CLI sign-in'
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {hostLabel === null
                ? t(
                    'auto.components.settings.ZcodePlanAccountsSection.usingCliHelp',
                    'Mio reads the selected Coding Plan from the ZCode CLI credential store on this computer. Save an API key below to link the plan here instead.'
                  )
                : t(
                    'auto.components.settings.ZcodePlanAccountsSection.usingCliOnHostHelp',
                    'Mio reads the selected Coding Plan from the ZCode CLI credential store on {{host}}. Save an API key below to link the plan there instead.',
                    { host: hostLabel }
                  )}
            </p>
          </>
        ) : (
          <>
            <p className="text-xs font-medium">
              {t(
                'auto.components.settings.ZcodePlanAccountsSection.notConfigured',
                'No GLM Coding Plan linked'
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {hostLabel === null
                ? t(
                    'auto.components.settings.ZcodePlanAccountsSection.notConfiguredHelp',
                    'Save the plan API key below, or sign in with the ZCode CLI on this computer.'
                  )
                : t(
                    'auto.components.settings.ZcodePlanAccountsSection.notConfiguredOnHostHelp',
                    'Save the plan API key below, or sign in with the ZCode CLI on {{host}}.',
                    { host: hostLabel }
                  )}
            </p>
          </>
        )}
        {staleUsageError ? <p className="text-xs text-destructive">{staleUsageError}</p> : null}
      </UsageAccountStatusRow>

      {webClient ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'auto.components.settings.ZcodePlanAccountsSection.hostOnly',
            'Change the plan site and API key in the desktop app on the computer running Mio.'
          )}
        </p>
      ) : null}

      <SearchableSetting
        title={t('auto.components.settings.ZcodePlanAccountsSection.siteTitle', 'Plan site')}
        description={t(
          'auto.components.settings.ZcodePlanAccountsSection.siteDescription',
          'Pick the console your Coding Plan belongs to: Z.AI for the international site, Zhipu BigModel for the mainland site.'
        )}
        keywords={SEARCH_KEYWORDS}
        className="space-y-2 py-3"
      >
        <Label htmlFor="zcode-plan-site">
          {t('auto.components.settings.ZcodePlanAccountsSection.siteTitle', 'Plan site')}
        </Label>
        <Select
          value={site ?? ''}
          onValueChange={handleSiteChange}
          disabled={credentialBusy || !siteEditable}
        >
          <SelectTrigger id="zcode-plan-site" size="sm" className="w-full">
            <SelectValue
              placeholder={t(
                'auto.components.settings.ZcodePlanAccountsSection.siteUnavailable',
                'Host plan site unavailable'
              )}
            />
          </SelectTrigger>
          <SelectContent>
            {(['zai', 'bigmodel'] as const).map((option) => (
              <SelectItem key={option} value={option}>
                {siteLabel(option, t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SearchableSetting>

      <SearchableSetting
        title={t('auto.components.settings.ZcodePlanAccountsSection.keyTitle', 'API key')}
        description={zcodePlanKeyDescription(host, t)}
        keywords={SEARCH_KEYWORDS}
        className="space-y-2 py-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Label htmlFor="zcode-plan-api-key">
              {t('auto.components.settings.ZcodePlanAccountsSection.keyTitle', 'API key')}
            </Label>
            {!detailsUnavailable ? (
              <Badge variant={apiKeyConfigured ? 'secondary' : 'outline'}>
                {apiKeyConfigured ? <Lock className="size-3" /> : <LockOpen className="size-3" />}
                {apiKeyConfigured
                  ? t('auto.components.settings.ZcodePlanAccountsSection.saved', 'Saved')
                  : t('auto.components.settings.ZcodePlanAccountsSection.notSaved', 'Not saved')}
              </Badge>
            ) : null}
          </div>
        </div>
        <UnsealedCredentialNotice
          protection={status?.apiKeyProtection ?? null}
          credentialName={t(
            'auto.components.settings.ZcodePlanAccountsSection.title',
            'GLM Coding Plan'
          )}
        />
        {unreadableNotice ? (
          <p className="text-xs text-muted-foreground">{unreadableNotice}</p>
        ) : null}
        <div className="flex gap-2">
          <Input
            id="zcode-plan-api-key"
            type="password"
            disabled={credentialBusy || !keyEditable}
            value={apiKeyDraft}
            onChange={(e) => setApiKeyDraft(e.target.value)}
            placeholder={t(
              'auto.components.settings.ZcodePlanAccountsSection.keyPlaceholder',
              'Paste your GLM Coding Plan API key'
            )}
            spellCheck={false}
            className="flex-1"
          />
          <Button
            size="xs"
            onClick={() => void saveApiKey()}
            disabled={credentialBusy || !keyEditable || !apiKeyDraft.trim()}
            className="shrink-0"
          >
            {credentialBusy ? <Loader2 className="size-3 animate-spin" /> : null}
            {apiKeyConfigured
              ? t('auto.components.settings.ZcodePlanAccountsSection.replace', 'Replace')
              : t('auto.components.settings.ZcodePlanAccountsSection.save', 'Save')}
          </Button>
          {apiKeyConfigured ? (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void clearApiKey()}
              disabled={credentialBusy || !credentialEditable}
              className="shrink-0"
            >
              {t('auto.components.settings.ZcodePlanAccountsSection.forgetKey', 'Forget key')}
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            'auto.components.settings.ZcodePlanAccountsSection.keyHelp',
            'The same key your coding tools use for the plan (for example Claude Code with ANTHROPIC_BASE_URL pointed at the site). Switching the site above changes which host receives it.'
          )}
        </p>
      </SearchableSetting>

      {!webClient && hostLabel === null ? <ZcodeCliSetupSection /> : null}

      {usageWindows.length > 0 ? (
        <SearchableSetting
          title={t('auto.components.settings.ZcodePlanAccountsSection.usageTitle', 'Plan usage')}
          description={t(
            'auto.components.settings.ZcodePlanAccountsSection.usageDescription',
            'Live quota windows for the linked Coding Plan, refreshed with the status bar usage cycle.'
          )}
          keywords={SEARCH_KEYWORDS}
          className="py-3"
        >
          <div className="space-y-1">
            {usageWindows.map((row) => (
              <ZcodeUsageWindowView key={row.kind} row={row} now={now} />
            ))}
            {usage?.planType ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  'auto.components.settings.ZcodePlanAccountsSection.planLevel',
                  'Plan: {{value0}}',
                  { value0: usage.planType }
                )}
              </p>
            ) : null}
          </div>
        </SearchableSetting>
      ) : null}
    </UsageAccountSection>
  )
}
