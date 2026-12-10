import { ChevronDown, Shield } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import type { BugfixRisk } from '../../../../../shared/automations/bugfix-risk'

export function BugfixRiskEvidence({ risk }: { risk: BugfixRisk }) {
  const t = useTranslate()
  const title = {
    L0: t('automations.regression.risk.documentation', 'Documentation only'),
    L1: t('automations.regression.risk.standard', 'Standard review'),
    L2: t('automations.regression.risk.manual', 'Manual review required'),
    unclassified: t('automations.regression.risk.unclassified', 'Risk unclassified')
  }[risk.level]
  const summary =
    risk.level === 'unclassified'
      ? risk.cause === 'policy'
        ? t(
            'automations.regression.risk.invalidPolicy',
            'Check protected_paths in the original pipeline.yaml before merging.'
          )
        : t(
            'automations.regression.risk.diffUnavailable',
            'Inspect the candidate diff before merging. Mio could not read all changed paths.'
          )
      : risk.level === 'L2'
        ? t('automations.regression.risk.protectedFiles', '{{count}} paths require review', {
            count: risk.reviewCount
          })
        : t('automations.regression.risk.changedFiles', 'Changed paths: {{count}}', {
            count: risk.fileCount
          })
  const header = (
    <span className="flex min-w-0 flex-1 items-start gap-2 text-left">
      <Shield aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {risk.level !== 'unclassified' && (
            <Badge variant={risk.level === 'L2' ? 'warning' : 'outline'}>{risk.level}</Badge>
          )}
          <span className="text-sm font-semibold">{title}</span>
        </span>
        <span className="mt-1 block text-xs font-normal text-muted-foreground">{summary}</span>
      </span>
    </span>
  )
  if (risk.level !== 'L2') {
    return <div className="px-3 py-3">{header}</div>
  }
  return (
    <Collapsible>
      <CollapsibleTrigger variant="row">
        <span className="flex w-full min-w-0 items-start gap-2 px-3 py-1">
          {header}
          <ChevronDown
            aria-hidden="true"
            className="mt-1 size-3.5 shrink-0 text-muted-foreground group-data-[state=open]:rotate-180"
          />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="space-y-1.5 px-3 pb-3 pl-9">
          {risk.findings.map(({ path, reason }) => (
            <li key={path} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
              <code className="break-all font-mono">{path}</code>
              <span className="text-muted-foreground">
                {reason === 'protected-path'
                  ? t('automations.regression.risk.protectedPath', 'Protected path')
                  : t('automations.regression.risk.gitEntry', 'Symlink, submodule or file mode')}
              </span>
            </li>
          ))}
          {risk.reviewCount > risk.findings.length && (
            <li className="text-xs text-muted-foreground">
              {t('automations.regression.risk.more', '{{count}} more paths in the candidate diff', {
                count: risk.reviewCount - risk.findings.length
              })}
            </li>
          )}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}
