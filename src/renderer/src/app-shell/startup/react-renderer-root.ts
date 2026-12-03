import { createRoot, type Root } from 'react-dom/client'

type RendererRootHotData = {
  mioRendererRoot?: Root
}

export function getOrCreateRendererRoot(
  container: HTMLElement,
  hotData?: RendererRootHotData
): Root {
  const existingRoot = hotData?.mioRendererRoot
  if (existingRoot) {
    return existingRoot
  }
  const root = createRoot(container)
  if (hotData) {
    hotData.mioRendererRoot = root
  }
  return root
}
