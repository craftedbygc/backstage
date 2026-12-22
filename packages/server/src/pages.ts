/**
 * The pages a person sees while signing in (the connector's consent, Studio's
 * popup, and what either says when it can't go on), in Studio's design system.
 * One self-contained document each: no requests, and no script unless a page
 * brings its own.
 */
import {randomToken} from './crypto'
import {PAGE_FONT} from './pageFont.generated'

/**
 * Studio's tokens, by the same names. This package can't import Studio at
 * runtime, so the ones used here are copied; `pages.test.ts` keeps them equal
 * to `deriveStudioTokens()`.
 */
export const PAGE_TOKENS = {
  '--studio-bg': '#09090a',
  '--studio-panel': '#161618',
  '--studio-field': '#101012',
  '--studio-text': 'rgba(255,255,255,0.93)',
  '--studio-text-2': 'rgba(255,255,255,0.63)',
  '--studio-line': 'rgba(255,255,255,0.09)',
  '--studio-hover': 'rgba(255,255,255,0.055)',
  '--studio-press': 'rgba(255,255,255,0.08)',
  '--studio-act': '#eaddcd',
  '--studio-act-ink': 'rgb(33,31,29)',
  '--studio-accent-ring': 'rgba(234,221,205,0.75)',
  '--studio-unsaved': '#f5d36b',
  '--studio-edge': 'inset 0 1px 0 rgba(255,255,255,0.075)',
  '--studio-edge-strong': 'inset 0 1px 0 rgba(255,255,255,0.28)',
  '--studio-pane-r': '12px',
  '--studio-radius': '8px',
  '--studio-r-sm': '7px',
  '--studio-font': '"Geist",system-ui,sans-serif',
  '--studio-t-fast': '140ms',
  '--studio-ease': 'cubic-bezier(.2,.8,.2,1)',
} as const

const CSS = `
@font-face { font-family: 'Geist'; font-weight: 100 900; src: url(${PAGE_FONT}) format('woff2'); }
:root { color-scheme: dark; ${Object.entries(PAGE_TOKENS)
  .map(([name, value]) => `${name}: ${value};`)
  .join(' ')} }
* { box-sizing: border-box; margin: 0; }
body {
  min-height: 100vh; display: grid; place-items: center; padding: 24px 16px;
  background: var(--studio-bg); color: var(--studio-text);
  font: 13px/20px var(--studio-font); -webkit-font-smoothing: antialiased;
}
main {
  width: 100%; max-width: 400px; padding: 24px; display: grid; gap: 16px;
  background: var(--studio-panel); border-radius: var(--studio-pane-r);
  box-shadow: var(--studio-edge); overflow-wrap: anywhere;
}
h1 { font-size: 18px; line-height: 24px; font-weight: 600; text-wrap: balance; }
p, dt, li { color: var(--studio-text-2); }
.brand { font-size: 12px; line-height: 16px; font-weight: 500; }
strong { color: var(--studio-text); font-weight: 500; }
dl { background: var(--studio-field); border-radius: var(--studio-radius); padding: 0 12px; }
dl > div { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; }
dl > div + div { border-top: 1px solid var(--studio-line); }
dt { flex: none; }
dd { text-align: right; min-width: 0; }
.warn { color: var(--studio-unsaved); }
ul { padding-left: 16px; display: grid; gap: 4px; }
form { display: flex; flex-wrap: wrap; gap: 8px; }
button {
  flex: 1 1 auto; height: 36px; padding: 0 14px; border: 0; cursor: pointer;
  border-radius: var(--studio-r-sm); font: 500 13px/20px var(--studio-font);
  background: transparent; color: var(--studio-text-2);
  box-shadow: inset 0 0 0 1px var(--studio-line);
  transition: background-color var(--studio-t-fast) var(--studio-ease),
    color var(--studio-t-fast) var(--studio-ease),
    filter var(--studio-t-fast) var(--studio-ease);
}
button:hover { background: var(--studio-hover); color: var(--studio-text); }
button:active { background: var(--studio-press); }
button.primary {
  flex-grow: 3; background: var(--studio-act); color: var(--studio-act-ink);
  box-shadow: var(--studio-edge-strong);
}
button.primary:hover { filter: brightness(1.08); }
button.primary:active { filter: brightness(.94); }
button:focus-visible { outline: 1.5px solid var(--studio-accent-ring); outline-offset: 1px; }
`

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

export type PageOptions = {
  /** Plain text; also the heading. */
  title: string
  /** HTML under the heading: escape what goes in it. */
  body?: string
  /** Runs under the page's nonce. */
  script?: string
  status?: number
  /** Added to; the security headers below win. */
  headers?: Headers
}

/** A sign-in page as a response, with its security headers. */
export function signInPage(options: PageOptions): Response {
  const {title, body = '', script, status = 200} = options
  const headers = options.headers ?? new Headers()
  const nonce = randomToken(16)
  // No `form-action`: browsers apply it to the redirects after the consent
  // form too, which go to Google and then to any agent's own callback.
  headers.set(
    'content-security-policy',
    [
      "default-src 'none'",
      `style-src 'nonce-${nonce}'`,
      'font-src data:',
      ...(script ? [`script-src 'nonce-${nonce}'`] : []),
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  )
  headers.set('content-type', 'text/html; charset=utf-8')
  headers.set('cache-control', 'no-store')
  headers.set('x-content-type-options', 'nosniff')
  headers.set('x-frame-options', 'DENY')
  // Not `no-referrer`: the consent form's POST would then say `Origin: null`,
  // and the OAuth library checks it.
  headers.set('referrer-policy', 'same-origin')
  const heading = escapeHtml(title)
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${heading} · Backstage</title>
<style nonce="${nonce}">${CSS}</style>
</head>
<body>
<main>
<p class="brand">Backstage</p>
<h1>${heading}</h1>
${body}
</main>
${script ? `<script nonce="${nonce}">${script}</script>` : ''}
</body>
</html>
`,
    {status, headers},
  )
}

/** A page that only says something. */
export const messagePage = (
  title: string,
  message: string,
  status: number,
  headers?: Headers,
) => signInPage({title, body: `<p>${escapeHtml(message)}</p>`, status, headers})
