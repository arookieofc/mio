import { useId, useRef, useState } from 'react'
import { FolderPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { createRuntimeSshDirectory } from '@/runtime/hosts/ssh/runtime-ssh-target-management'
import { validSshFolderName } from '../../../../../shared/remote-runtime/ssh/ssh-folder-creation'

type Props = {
  targetId: string
  environmentId?: string
  parent: string
  disabled: boolean
  onOpen: () => void
  onCreated: (name: string) => void
}

export function NewSshFolder({
  targetId,
  environmentId,
  parent,
  disabled,
  onOpen,
  onCreated
}: Props) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const label = t(
    'auto.components.right.sidebar.FileExplorerBackgroundMenu.3b5e2dcb8d',
    'New Folder'
  )
  const folderName = t('auto.components.sidebar.AddRepoSteps.cloneFolderName', 'Folder name')
  const invalid = name && !validSshFolderName(name, parent)
  const message = invalid
    ? t('sidebar.sshFolder.invalid', 'Enter a valid folder name without path separators.')
    : error
  const blocked = disabled || pending || !name.trim() || !!invalid

  async function create() {
    if (blocked) {
      return
    }
    setPending(true)
    setError('')
    const field = input.current
    const result = await createRuntimeSshDirectory(environmentId, {
      targetId,
      dirPath: parent,
      name
    }).catch(() => ({ status: 'failed' as const }))
    if (!field?.isConnected) {
      return
    }
    setPending(false)
    if (result.status === 'created') {
      setOpen(false)
      onCreated(name)
      return
    }
    if (result.status === 'exists') {
      setError(
        t('explorerMove.collision', '“{{name}}” already exists in the destination.', { name })
      )
    } else if (result.status === 'denied') {
      setError(t('settings.ssh.errors.permissionDenied', 'Permission denied'))
    } else {
      setError(
        t(
          'sidebar.sshFolder.failed',
          'Could not create the folder. Check the SSH connection and folder permissions.'
        )
      )
    }
    field.focus()
    field.select()
  }

  return (
    <Popover
      modal
      open={open}
      onOpenChange={(next) => {
        if (pending) {
          return
        }
        if (next) {
          onOpen()
          setName('')
          setError('')
        }
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" size="xs" variant="outline" disabled={disabled} className="shrink-0">
          <FolderPlus />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72" aria-label={label}>
        <div className="space-y-2 p-3">
          <label className="block space-y-1 text-xs font-medium">
            <span>{folderName}</span>
            <Input
              ref={input}
              density="compact"
              value={name}
              readOnly={pending}
              maxLength={255}
              aria-invalid={!!message}
              aria-describedby={message ? errorId : undefined}
              onChange={(event) => {
                setName(event.target.value)
                setError('')
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  event.stopPropagation()
                  void create()
                }
              }}
            />
          </label>
          {message && (
            <p id={errorId} role="alert" className="text-xs text-destructive break-words">
              {message}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            {pending && (
              <span className="animate-in fade-in delay-200 fill-mode-backwards">
                <LoadingSpinner className="size-3.5" />
              </span>
            )}
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              {t('auto.components.sidebar.RemoteFileBrowser.f8b1deb1a4', 'Cancel')}
            </Button>
            <Button type="button" size="xs" disabled={blocked} onClick={() => void create()}>
              {t('auto.components.sidebar.ProjectGroupNameDialog.create', 'Create')}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
