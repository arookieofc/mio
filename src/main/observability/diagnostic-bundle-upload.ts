import { URL } from 'node:url'

export function validateUploadUrl(uploadUrl: string, tokenEndpoint: string): void {
  let parsedUpload: URL
  try {
    parsedUpload = new URL(uploadUrl)
  } catch {
    throw new Error('invalid upload_url from token endpoint')
  }
  let parsedToken: URL
  try {
    parsedToken = new URL(tokenEndpoint)
  } catch {
    throw new Error('invalid tokenEndpoint configuration')
  }
  const tokenIsHttps = parsedToken.protocol === 'https:'
  if (tokenIsHttps && parsedUpload.protocol !== 'https:') {
    throw new Error('upload_url must use https when tokenEndpoint is https')
  }
  if (parsedUpload.protocol !== 'https:' && parsedUpload.protocol !== 'http:') {
    throw new Error('upload_url must use http(s)')
  }
  // HTTPS alone cannot prevent a compromised endpoint from redirecting uploads to another host.
  if (parsedUpload.host !== parsedToken.host) {
    throw new Error('upload_url host must match tokenEndpoint host')
  }
}
