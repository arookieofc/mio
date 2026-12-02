import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'

export function PRViewedCheckbox({
  checked,
  pending,
  filePath,
  onToggle
}: {
  checked: boolean
  pending: boolean
  filePath: string
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = t('auto.components.GitHubItemDialog.af924014f8', 'Viewed')
  const [showSpinner, setShowSpinner] = useState(false)

  useEffect(() => {
    if (!pending) {
      setShowSpinner(false)
      return
    }
    const timer = setTimeout(() => setShowSpinner(true), 200)
    return () => clearTimeout(timer)
  }, [pending])

  return (
    <Button
      type="button"
      variant={checked ? 'ghost-inset' : 'ghost-muted'}
      size="xs"
      role="checkbox"
      aria-checked={checked}
      aria-label={`${label} ${filePath}`}
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      onClick={(event) => {
        event.stopPropagation()
        if (!pending) {
          onToggle()
        }
      }}
      className="aria-disabled:cursor-default"
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-4 items-center justify-center rounded-sm border transition-colors',
          checked
            ? 'border-foreground bg-foreground text-background'
            : 'border-muted-foreground bg-background'
        )}
      >
        {pending && showSpinner ? (
          <LoadingSpinner className="size-3" />
        ) : checked ? (
          <Check className="size-3" />
        ) : null}
      </span>
      <span>{label}</span>
    </Button>
  )
}
