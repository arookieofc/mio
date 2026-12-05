import type { ServerResponse } from 'node:http'

export function sendLinearData(response: ServerResponse, data: unknown) {
  response.writeHead(200, { 'content-type': 'application/json', 'x-linear-proof': 'retained' })
  response.end(JSON.stringify({ data, extensions: { proof: 'retained' } }))
}
