// CI release builds substitute telemetry credentials; contributor builds use null and console-mirror only.
// No runtime env fallback: shell exports must not enable telemetry transmission.
declare const MIO_BUILD_IDENTITY: 'stable' | 'rc' | null
declare const MIO_POSTHOG_WRITE_KEY: string | null

// CI supplies the diagnostics token endpoint; null disables upload in contributor builds.
// MIO_DIAGNOSTICS_TOKEN_URL overrides it for developers testing packaged builds against staging.
declare const MIO_DIAGNOSTICS_TOKEN_URL: string | null

// Full commit the build was made from (`git rev-parse HEAD`); official skill installs pin to it.
declare const MIO_BUILD_COMMIT: string

// MIO_LAYOUT_OWNER is declared and read in one place: src/shared/workspace-layout/layout-owner-switch.ts.

declare namespace NodeJS {
  // Packaged runtimes set `resourcesPath` via native/distribution hosts rather than plain Node.
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Augmenting built-in @types/node interface requires interface merging.
  interface Process {
    readonly resourcesPath?: string
  }
}
