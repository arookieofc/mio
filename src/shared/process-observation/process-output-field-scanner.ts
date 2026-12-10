import { scanTextFields } from '../text/scan-text-fields'
import { iterateTextLines } from '../text/text-lines'

export const PROCESS_OUTPUT_FIELD_SCAN_MAX_CHARS = 4096

export function iterateProcessOutputLines(output: string): Generator<string> {
  return iterateTextLines(output, false)
}

// Why: command output can include noisy paste-sized rows; port scanners only need early fields.
export function getProcessOutputFields(line: string, maxFields: number): string[] {
  if (maxFields <= 0) {
    return []
  }
  return scanTextFields(line, maxFields, PROCESS_OUTPUT_FIELD_SCAN_MAX_CHARS)
}
