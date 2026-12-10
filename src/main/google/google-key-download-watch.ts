import 'node:fs'
import 'node:fs/promises'
import 'node:path'
import '../../shared/google/google-client-config'
import './google-client-file'
import '../../shared/file-watch/windows-deleted-directory-watch'

// Google names the key client_secret_<id>.json; a repeat download adds " (1)" before .json.
export const GOOGLE_KEY_FILE_NAME = /^client_secret_.+\.json$/
