import { toast } from 'sonner'

async function copyText(
  text: string,
  successMessage: string,
  failureMessage: string,
  exposeError: boolean
): Promise<void> {
  try {
    await window.api.ui.writeClipboardText(text)
    toast.success(successMessage)
  } catch (error) {
    toast.error(exposeError && error instanceof Error ? error.message : failureMessage)
  }
}

export function copyTextWithToast(
  text: string,
  successMessage: string,
  failureMessage: string
): Promise<void> {
  return copyText(text, successMessage, failureMessage, false)
}

export function copyTextWithErrorToast(
  text: string,
  successMessage: string,
  failureMessage: string
): Promise<void> {
  return copyText(text, successMessage, failureMessage, true)
}
