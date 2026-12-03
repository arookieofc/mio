import type { RuntimeNotifier } from './runtime-notifier-contract'
import { MioRuntimeWithPtyController } from '../../terminal/lifecycle/mio-runtime-pty-controller'

export abstract class RuntimeNotifierBinding extends MioRuntimeWithPtyController {
  setNotifier(notifier: RuntimeNotifier | null): void {
    this.notifier = notifier
    if (notifier) {
      this.repositoryForkBackfill.start()
      queueMicrotask(() => this.retrySleptMailboxWakes())
    }
  }

  protected countTerminalSideEffectConsumingClientEventListeners(): number {
    return this.clientEvents.countTerminalSideEffectConsumers()
  }
}
