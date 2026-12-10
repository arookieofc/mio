import type { BundledSkillGuide } from './bundled-skill-guide-table'

// CLI builds replace this source loader with the embedded guide data.
export async function readBundledGuides(): Promise<readonly BundledSkillGuide[]> {
  const generator =
    '../../../config/scripts/skills/bundle-generation/generate-bundled-skill-guides.mjs'
  return (await import(generator)).readBundledGuides()
}
