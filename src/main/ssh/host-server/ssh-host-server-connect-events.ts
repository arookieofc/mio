/** Carry classified codes only; telemetry maps them to enums without host names, paths or messages. */

export type HostServerUpdateReason =
  | 'connected'
  | 'updated'
  | 'update_deferred'
  | 'update_failed'
  | 'update_host_newer'
  | 'update_rolled_back'
  | 'update_check_failed'
