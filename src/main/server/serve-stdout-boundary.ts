type DiagnosticConsole = Pick<Console, 'debug' | 'error' | 'info' | 'log' | 'warn'>

export function reserveServeStdoutForReadiness(
  target: DiagnosticConsole = console,
  now: () => Date = () => new Date()
): void {
  // Stamp each diagnostic so headless logs line up with daemon and kernel logs (#40328).
  const stamped =
    (write: (...args: unknown[]) => void) =>
    (...args: unknown[]): void =>
      write(now().toISOString(), ...args)
  const writeWarning = stamped(target.warn.bind(target))
  // Why: stdout is the serve readiness API; route incidental diagnostics to stderr so JSON stays parseable.
  const writeDiagnostic = stamped(target.error.bind(target))
  target.warn = writeWarning
  target.error = writeDiagnostic
  target.debug = writeDiagnostic
  target.info = writeDiagnostic
  target.log = writeDiagnostic
}
