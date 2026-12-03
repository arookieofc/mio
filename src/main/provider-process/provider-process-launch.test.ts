import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveProviderChildEnv } from './provider-process-launch'

describe('resolveProviderChildEnv', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // zsh honors exported ARGV0, so agent tool shells ran host commands as `mio` (#49649).
  it('keeps the AppImage runtime out of Linux provider children', () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
    const env = resolveProviderChildEnv(
      {
        env: {
          PATH: '/home/u/.config/mio/linux-mio-cli-shim:/tmp/.mount_mioX/usr/bin:/usr/bin',
          MIO_CLI_COMMAND: '/home/u/.config/mio/linux-mio-cli-shim/mio'
        }
      },
      {
        APPIMAGE: '/home/u/Mio.AppImage',
        APPDIR: '/tmp/.mount_mioX',
        ARGV0: 'mio',
        OWD: '/home/u',
        LD_LIBRARY_PATH: '/tmp/.mount_mioX/usr/lib',
        PATH: '/usr/bin',
        HOME: '/home/u'
      }
    )

    expect(env).toEqual({
      PATH: '/home/u/.config/mio/linux-mio-cli-shim:/usr/bin',
      MIO_CLI_COMMAND: '/home/u/.config/mio/linux-mio-cli-shim/mio',
      HOME: '/home/u'
    })
  })
})
