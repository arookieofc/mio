import type { StatusBarItem } from '../../../../../shared/ui-chrome/ui-chrome-types'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export type StatusBarToggleDefinition = {
  id: StatusBarItem
  title: string
  description: string
  keywords: string[]
  toggleDescription: string
}

export const usageKeyword = () =>
  translateSearchKeyword('auto.components.settings.appearance.search.00a028f25f', 'usage')

export const tokenUsageKeywords = () => [
  ...usageKeyword(),
  ...translateSearchKeyword('auto.components.settings.appearance.search.afbb6a3767', 'tokens'),
  ...translateSearchKeyword('auto.components.settings.appearance.search.edbf0f63a0', 'cost')
]

export const subscriptionUsageKeywords = () => [
  ...usageKeyword(),
  ...translateSearchKeyword('auto.components.settings.appearance.search.de586def95', 'subscription')
]

export const withStatusBarSearchKeyword = <Definition extends { keywords: string[] }>(
  definition: Definition
) => ({
  ...definition,
  keywords: [
    ...translateSearchKeyword(
      'auto.components.settings.appearance.search.896eb53fd4',
      'status bar'
    ),
    ...definition.keywords
  ]
})
