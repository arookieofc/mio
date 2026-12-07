import type {
  MobileProjectSectionCatalog,
  MobileProjectSectionsResult
} from '../../../../shared/sidebar-list/catalog/mobile-project-sections-contract'

// Retain the last catalog after window close; stale grouping is better than none.
let latestCatalog: MobileProjectSectionCatalog | null = null

export function readMobileProjectSections(): MobileProjectSectionsResult {
  return { catalog: latestCatalog }
}
