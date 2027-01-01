/**
 * Fetches an asset from where the page serves them, or `undefined` if it isn't
 * there. Many servers answer with the app's HTML page for a file they don't
 * have, so that counts as missing too.
 */
export async function fetchServedAsset(
  url: string,
  assetId: string,
  init?: RequestInit,
): Promise<Response | undefined> {
  const response = await fetch(url, init)
  if (!response.ok) return undefined
  const isPage = response.headers.get('content-type')?.startsWith('text/html')
  return isPage && !/html?$/i.test(assetId) ? undefined : response
}
