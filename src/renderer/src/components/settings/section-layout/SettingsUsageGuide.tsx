import { ArrowRight, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SettingsGroup } from './SettingsGroup'

export type SettingsUsageStep = {
  key: string
  title: string
  description: string
}

export function SettingsUsageGuide({
  title,
  description,
  steps,
  action
}: {
  title: string
  description?: string
  steps?: readonly SettingsUsageStep[]
  action?: {
    title: string
    description: string
    icon: LucideIcon
    onClick: () => void
  }
}): React.JSX.Element {
  return (
    <SettingsGroup title={title} description={description} bodyClassName="py-4">
      <div className="space-y-4">
        {steps && (
          <ol className="space-y-3">
            {steps.map((step, index) => (
              <li key={step.key} className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/30 text-[11px] font-semibold text-muted-foreground">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-medium">{step.title}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
        {action && (
          <Button
            type="button"
            variant="ghost"
            className="h-auto w-full justify-start whitespace-normal rounded-md border border-border/60 bg-muted/20 px-4 py-3 text-left hover:bg-muted/35 hover:text-foreground"
            onClick={action.onClick}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground">
              <action.icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="block text-sm font-medium text-foreground">{action.title}</span>
              <span className="block text-xs font-normal text-muted-foreground">
                {action.description}
              </span>
            </span>
            <ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground" />
          </Button>
        )}
      </div>
    </SettingsGroup>
  )
}
