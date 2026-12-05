import { act } from '@testing-library/react'
import { useAppStore } from '../../../../store/index'
import type { accountSettings } from './ai-vault-account-test-fixture'
export async function changeSettings(
  update: (settings: ReturnType<typeof accountSettings>) => ReturnType<typeof accountSettings>
) {
  await act(async () => {
    const settings = useAppStore.getState().settings
    if (!settings) {
      throw new Error('Missing fixture settings')
    }
    useAppStore.setState({ settings: update(settings) })
  })
}
