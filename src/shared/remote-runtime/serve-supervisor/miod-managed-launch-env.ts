/** Managed launches alone enable idle exit and name the activation fence that keeps updates/rollbacks alive.
 * Dependency-free so the miod launcher can read it. */
export const MIOD_MANAGED_ACTIVATION_ROOT_ENV = 'MIO_MIOD_MANAGED_ACTIVATION_ROOT'

/** Host login env naming a machine's own managed-server data on a shared home; clones copy /etc/machine-id. */
export const MIO_MACHINE_NAME_ENV = 'MIO_MACHINE_NAME'
