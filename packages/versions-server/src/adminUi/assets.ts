/**
 * The admin page the server hosts at its root (`<basePath>/`): sign in with an
 * admin key, then manage sites, their default keys, projects and versions.
 * Three static files, same origin as the API, under a strict CSP.
 *
 * The page's script is `client.ts`, bundled into `client.generated.ts` by
 * `yarn workspace @unseenco/backstage-versions-server run build:admin-ui`
 * (a test fails when the generated file is stale).
 */
import {ADMIN_CLIENT_JS} from './client.generated'
import {ADMIN_CSS} from './styles'

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Backstage versions</title>
<link rel="stylesheet" href="admin.css">
<script src="admin.js" defer></script>
</head>
<body>
<noscript>This page needs JavaScript.</noscript>
<div id="app"></div>
</body>
</html>
`

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

function headers(contentType: string): Headers {
  return new Headers({
    'content-type': contentType,
    'cache-control': 'no-cache',
    'content-security-policy': CSP,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
  })
}

/** The admin page's file at `path` (relative to the base path), if any. */
export function adminAsset(
  path: string,
): {body: string; headers: Headers} | undefined {
  if (path === '/' || path === '/index.html')
    return {body: PAGE, headers: headers('text/html; charset=utf-8')}
  if (path === '/admin.js')
    return {
      body: ADMIN_CLIENT_JS,
      headers: headers('text/javascript; charset=utf-8'),
    }
  if (path === '/admin.css')
    return {body: ADMIN_CSS, headers: headers('text/css; charset=utf-8')}
  return undefined
}
