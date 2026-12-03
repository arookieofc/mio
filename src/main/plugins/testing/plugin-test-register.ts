/** `node --import mio-test-register.mjs`: installs the plugin test hooks shipped beside it. */
import { register } from 'node:module'

register('./mio-test-hooks.mjs', import.meta.url)
