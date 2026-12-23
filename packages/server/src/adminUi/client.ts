/**
 * The admin page's script (bundled into `client.generated.ts`). Plain DOM, no
 * framework. Everything is built with createElement/textContent, and styled
 * through classes only: the page runs under a strict CSP and handles secrets.
 */
import {
  DEFAULT_VERSIONS_ENDPOINT,
  ID_PATTERN_SOURCE,
  VERSIONS_LIMITS,
} from '../protocol'
import {isAllowedOriginEntry, isOriginPattern} from '../allowedOrigins'

// ---------------------------------------------------------------- types

type Site = {
  id: string
  accountId: string
  name: string
  allowedOrigins?: string[]
  mcpEnabled?: true
  createdAt: string
  updatedAt: string
}

type KeyInfo = {
  id: string
  kind?: string
  name: string
  createdAt: string
  revokedAt?: string
  isDefault?: boolean
}

type ProjectRow = {
  projectId: string
  versions: number
  deleted: number
  lastSavedAt?: string
}

type SessionRow = {
  id: string
  person: {id: string; name: string; email: string}
  origin: string
  createdAt: string
  expiresAt: string
}

type VersionRow = {
  id: string
  label: string
  author?: {name: string}
  createdAt: string
  status: string
  deletedAt?: string
}

type Child = Node | string | null | undefined | false
type PropValue = string | boolean | number | EventListener | undefined
type Props = Record<string, PropValue>

// ---------------------------------------------------------------- dom helpers

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === false) continue
      if (typeof v === 'function') {
        el.addEventListener(k.replace(/^on/, ''), v)
      } else if (k === 'class') {
        el.className = String(v)
      } else if (typeof v === 'boolean' || k === 'value') {
        Reflect.set(el, k, v)
      } else {
        el.setAttribute(k, String(v))
      }
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue
    el.append(typeof c === 'string' ? document.createTextNode(c) : c)
  }
  return el
}

function clear(el: Element) {
  el.replaceChildren()
}

// ---------------------------------------------------------------- state

const STORAGE_KEY = 'backstage-versions-admin-key'
const API_BASE = new URL('v1', location.href)
const API_BASE_TEXT = API_BASE.href.replace(/\/+$/, '')
const MASK = 'bs_site_••••••••'
const ID_RE = new RegExp(ID_PATTERN_SOURCE)

let adminKey = ''
let signedIn = false
let sites: Site[] = []
let sidebarEl: HTMLElement | undefined
let mainEl: HTMLElement | undefined
let selection: string | undefined // site id, or 'new'

const root = document.getElementById('app')!
const toastHost = h('div', {class: 'toasts', role: 'status'})
document.body.append(toastHost)

// ---------------------------------------------------------------- api

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Already dealt with (signed out); callers shouldn't show it. */
    readonly handled = false,
  ) {
    super(message)
  }
}

async function api<T = Record<string, unknown>>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${adminKey}`,
  }
  if (body !== undefined) headers['content-type'] = 'application/json'
  let res: Response
  try {
    res = await fetch(new URL(path, API_BASE.href + '/'), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
  } catch {
    throw new ApiError(0, 'Could not reach the server.')
  }
  let json: {ok?: boolean; message?: string} | undefined
  try {
    json = await res.json()
  } catch {
    json = undefined
  }
  if (res.ok && json?.ok !== false) return json as T
  if (res.status === 401 && signedIn) {
    signOut('Your admin key no longer works.')
    throw new ApiError(401, 'Unauthorized', true)
  }
  throw new ApiError(
    res.status,
    json?.message || `Request failed (${res.status}).`,
  )
}

const enc = encodeURIComponent
const sitePath = (id: string) => `admin/sites/${enc(id)}`

function fail(e: unknown) {
  if (e instanceof ApiError && e.handled) return
  toast(e instanceof Error ? e.message : String(e), true)
}

/** Runs `fn` with `btn` disabled, toasting any error. */
async function act(btn: HTMLButtonElement, fn: () => Promise<void>) {
  btn.disabled = true
  try {
    await fn()
  } catch (e) {
    fail(e)
  } finally {
    btn.disabled = false
  }
}

// ---------------------------------------------------------------- misc helpers

function toast(text: string, error = false) {
  const t = h('div', {class: error ? 'toast error' : 'toast'}, text)
  toastHost.append(t)
  setTimeout(() => t.remove(), error ? 6000 : 2000)
}

async function copyText(text: string, what = 'Copied') {
  try {
    await navigator.clipboard.writeText(text)
    toast(what)
  } catch {
    toast('Could not copy. Select the text and copy it by hand.', true)
  }
}

const DAY = 86400000
function relTime(iso?: string): string {
  if (!iso) return '–'
  const diff = new Date(iso).getTime() - Date.now()
  const abs = Math.abs(diff)
  const rtf = new Intl.RelativeTimeFormat('en', {numeric: 'auto'})
  if (abs < 60000) return 'just now'
  if (abs < 3600000) return rtf.format(Math.round(diff / 60000), 'minute')
  if (abs < DAY) return rtf.format(Math.round(diff / 3600000), 'hour')
  if (abs < 30 * DAY) return rtf.format(Math.round(diff / DAY), 'day')
  if (abs < 365 * DAY) return rtf.format(Math.round(diff / (30 * DAY)), 'month')
  return rtf.format(Math.round(diff / (365 * DAY)), 'year')
}

function fullDate(iso?: string): string {
  return iso ? new Date(iso).toLocaleString() : ''
}

function timeEl(iso?: string): HTMLElement {
  return h('span', {title: fullDate(iso)}, relTime(iso))
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/, '')
}

/** Parses one-origin-per-line text; returns an error message or the list. */
function parseOrigins(text: string): {origins?: string[]; error?: string} {
  const origins: string[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (!isAllowedOriginEntry(line))
      return {
        error: `"${line}" isn't an origin. Use the form https://review.example.com (no path, no trailing slash). The only wildcards are http://localhost:* and previews like https://deploy-preview-*--your-site.netlify.app.`,
      }
    if (!origins.includes(line)) origins.push(line)
  }
  return {origins}
}

function field(label: string, input: HTMLElement, hint?: string): HTMLElement {
  return h(
    'label',
    {class: 'field'},
    h('span', {class: 'label'}, label),
    input,
    hint ? h('span', {class: 'hint'}, hint) : null,
  )
}

function btn(
  text: string,
  onClick: (b: HTMLButtonElement) => void | Promise<void>,
  cls = '',
): HTMLButtonElement {
  const b = h('button', {type: 'button', class: `btn ${cls}`.trim()}, text)
  b.addEventListener('click', () => void act(b, async () => onClick(b)))
  return b
}

/** A button that asks "Sure?" inline before running `onConfirm`. */
function confirmBtn(
  text: string,
  message: string,
  confirmText: string,
  onConfirm: () => Promise<void>,
  cls = '',
): HTMLElement {
  const wrap = h('span', {class: 'inline-confirm'})
  const show = () => {
    clear(wrap)
    wrap.append(btn(text, ask, cls))
  }
  const ask = () => {
    clear(wrap)
    wrap.classList.add('asking')
    wrap.append(
      h('span', {class: 'confirm-text'}, message),
      btn(
        confirmText,
        async () => {
          await onConfirm()
          wrap.classList.remove('asking')
        },
        'danger',
      ),
      btn(
        'Cancel',
        () => {
          wrap.classList.remove('asking')
          show()
        },
        'ghost',
      ),
    )
    wrap.querySelector('button')?.focus()
  }
  show()
  return wrap
}

function copyBtn(getText: () => string | Promise<string>, what?: string) {
  return btn(
    'Copy',
    async () => {
      await copyText(await getText(), what)
    },
    'small',
  )
}

function table(heads: string[], rows: Child[][], cls = ''): HTMLElement {
  return h(
    'div',
    {class: 'table-wrap'},
    h(
      'table',
      {class: cls},
      h('thead', null, h('tr', null, ...heads.map((t) => h('th', null, t)))),
      h(
        'tbody',
        null,
        ...rows.map((r) => h('tr', null, ...r.map((c) => h('td', null, c)))),
      ),
    ),
  )
}

// ---------------------------------------------------------------- sign in

function signOut(message?: string) {
  adminKey = ''
  signedIn = false
  sites = []
  sessionStorage.removeItem(STORAGE_KEY)
  showSignIn(message)
}

function showSignIn(message?: string) {
  clear(root)
  const input = h('input', {
    type: 'password',
    class: 'mono',
    autocomplete: 'off',
    spellcheck: false,
    placeholder: 'bs_admin_…',
    'aria-label': 'Admin key',
  })
  const error = h('p', {class: 'error-line', role: 'alert'}, message ?? '')
  const submit = h('button', {type: 'submit', class: 'btn primary'}, 'Sign in')
  const form = h(
    'form',
    {class: 'card signin'},
    h('h1', null, 'Backstage versions'),
    h(
      'p',
      {class: 'muted'},
      'Sign in with an admin key (',
      h('code', null, 'bs_admin_…'),
      ") to manage this server's sites.",
    ),
    input,
    error,
    submit,
  )
  form.addEventListener('submit', (ev) => {
    ev.preventDefault()
    const key = input.value.trim()
    if (!key) {
      error.textContent = 'Enter your admin key.'
      return
    }
    error.textContent = ''
    submit.disabled = true
    void (async () => {
      adminKey = key
      signedIn = false
      try {
        const res = await api<{sites: Site[]}>('GET', 'admin/sites')
        sessionStorage.setItem(STORAGE_KEY, key)
        signedIn = true
        sites = res.sites
        showShell()
      } catch (e) {
        adminKey = ''
        const status = e instanceof ApiError ? e.status : 0
        error.textContent =
          status === 401
            ? 'Key not recognised.'
            : status === 403
              ? "That's not an admin key."
              : e instanceof Error
                ? e.message
                : String(e)
        submit.disabled = false
        input.focus()
      }
    })()
  })
  root.append(h('main', {class: 'center'}, form))
  input.focus()
}

// ---------------------------------------------------------------- shell

function showShell() {
  clear(root)
  sidebarEl = h('nav', {class: 'sidebar', 'aria-label': 'Sites'})
  mainEl = h('main', {class: 'main'})
  root.append(
    h(
      'header',
      {class: 'topbar'},
      h('strong', null, 'Backstage versions'),
      h('span', {class: 'server mono', title: 'API base'}, API_BASE_TEXT),
      h('span', {class: 'spacer'}),
      btn('Sign out', () => signOut(), 'small'),
    ),
    h('div', {class: 'layout'}, sidebarEl, mainEl),
  )
  readHash()
  renderSidebar()
  renderMain()
}

function readHash() {
  const hash = location.hash.replace(/^#/, '')
  if (hash === 'new') selection = 'new'
  else if (hash.startsWith('site='))
    selection = decodeURIComponent(hash.slice(5))
  else selection = undefined
}

function select(sel: string | undefined) {
  const hash = sel === 'new' ? '#new' : sel ? `#site=${enc(sel)}` : ''
  if (location.hash === hash) {
    renderSidebar()
    renderMain()
  } else {
    // hashchange re-renders.
    location.hash = hash
    if (!hash)
      history.replaceState(null, '', location.pathname + location.search)
  }
}

window.addEventListener('hashchange', () => {
  if (!signedIn) return
  readHash()
  renderSidebar()
  renderMain()
})

function renderSidebar() {
  if (!sidebarEl) return
  clear(sidebarEl)
  sidebarEl.append(
    h('h2', {class: 'side-title'}, 'Sites'),
    btn('New site', () => select('new'), `small primary new-site`),
  )
  if (!sites.length)
    sidebarEl.append(h('p', {class: 'muted pad'}, 'No sites yet.'))
  const list = h('ul', {class: 'site-list'})
  for (const s of sites) {
    const a = h(
      'a',
      {
        href: `#site=${enc(s.id)}`,
        class: s.id === selection ? 'site-item selected' : 'site-item',
        'aria-current': s.id === selection ? 'page' : undefined,
      },
      h('span', {class: 'site-name'}, s.name),
      h('span', {class: 'mono muted site-id'}, s.id),
    )
    list.append(h('li', null, a))
  }
  sidebarEl.append(list)
}

function renderMain() {
  if (!mainEl) return
  clear(mainEl)
  if (selection === 'new') {
    mainEl.append(newSiteView())
  } else if (selection) {
    const site = sites.find((s) => s.id === selection)
    if (site) mainEl.append(siteView(site))
    else mainEl.append(h('p', {class: 'muted pad'}, `No site "${selection}".`))
  } else {
    mainEl.append(
      h(
        'div',
        {class: 'card empty'},
        sites.length
          ? 'Select a site, or create a new one.'
          : 'No sites yet. Create the first one.',
      ),
    )
  }
}

// ---------------------------------------------------------------- new site

type Revealed = {siteId: string; key: string}
let justCreated: Revealed | undefined

function newSiteView(): HTMLElement {
  const name = h('input', {
    type: 'text',
    maxlength: VERSIONS_LIMITS.siteName,
    placeholder: 'Acme website',
  })
  const id = h('input', {
    type: 'text',
    class: 'mono',
    spellcheck: false,
    maxlength: 63,
    placeholder: 'acme-website',
  })
  const origins = h('textarea', {
    rows: 3,
    class: 'mono',
    spellcheck: false,
    placeholder: 'https://review.example.com',
  })
  const error = h('p', {class: 'error-line', role: 'alert'})
  let idTouched = false
  name.addEventListener('input', () => {
    if (!idTouched) id.value = slugify(name.value)
  })
  id.addEventListener('input', () => {
    idTouched = true
  })
  const submit = h(
    'button',
    {type: 'submit', class: 'btn primary'},
    'Create site',
  )
  const form = h(
    'form',
    {class: 'card form'},
    h('h2', null, 'New site'),
    field('Name', name),
    field(
      'Site id',
      id,
      'Lowercase letters, digits and dashes. Used in URLs and can’t be changed.',
    ),
    field(
      'Review site origins (optional)',
      origins,
      'One per line, e.g. https://review.example.com. Leave empty to allow any origin.',
    ),
    error,
    h('div', {class: 'row'}, submit),
  )
  form.addEventListener('submit', (ev) => {
    ev.preventDefault()
    error.textContent = ''
    const n = name.value.trim()
    const i = id.value.trim()
    if (!n) return void (error.textContent = 'Give the site a name.')
    if (!ID_RE.test(i))
      return void (error.textContent =
        'Site id must be lowercase letters, digits and dashes, starting with a letter or digit (max 63).')
    const parsed = parseOrigins(origins.value)
    if (parsed.error) return void (error.textContent = parsed.error)
    submit.disabled = true
    void (async () => {
      try {
        const body: Record<string, unknown> = {id: i, name: n}
        if (parsed.origins?.length) body['allowedOrigins'] = parsed.origins
        const res = await api<{
          site: Site
          defaultKey?: {key: string}
        }>('POST', 'admin/sites', body)
        sites = [...sites, res.site].sort((a, b) =>
          a.name.localeCompare(b.name),
        )
        justCreated = res.defaultKey
          ? {siteId: res.site.id, key: res.defaultKey.key}
          : undefined
        select(res.site.id)
        toast('Site created')
      } catch (e) {
        if (e instanceof ApiError && !e.handled) error.textContent = e.message
        submit.disabled = false
      }
    })()
  })
  queueMicrotask(() => name.focus())
  return form
}

// ---------------------------------------------------------------- site view

type Channel = 'site' | 'keys' | 'key'

type Ctx = {
  site: Site
  keys: KeyInfo[] | undefined
  keyError: string | undefined
  /** Default key, once fetched. */
  key: string | undefined
  /** Why the default key couldn't be fetched. */
  keyProblem: string | undefined
  revealed: boolean
  subs: Record<Channel, (() => void)[]>
  notify(c: Channel): void
  ensureKey(): Promise<string>
  loadKeys(): Promise<void>
}

function siteView(site: Site): HTMLElement {
  const ctx: Ctx = {
    site,
    keys: undefined,
    keyError: undefined,
    key: undefined,
    keyProblem: undefined,
    revealed: false,
    subs: {site: [], keys: [], key: []},
    notify(c) {
      for (const fn of this.subs[c]) fn()
    },
    async ensureKey() {
      if (this.key) return this.key
      try {
        const res = await api<{key: {key: string}}>(
          'GET',
          `${sitePath(this.site.id)}/default-key`,
        )
        this.key = res.key.key
        this.keyProblem = undefined
        this.notify('key')
        return res.key.key
      } catch (e) {
        if (e instanceof ApiError && !e.handled) {
          this.keyProblem =
            e.status === 409
              ? `${e.message} Rotate the key to issue a new one.`
              : e.message
          this.notify('key')
        }
        throw e
      }
    },
    async loadKeys() {
      try {
        const res = await api<{keys: KeyInfo[]}>(
          'GET',
          `${sitePath(this.site.id)}/keys`,
        )
        this.keys = res.keys
        this.keyError = undefined
      } catch (e) {
        if (e instanceof ApiError && !e.handled) this.keyError = e.message
      }
      this.notify('keys')
    },
  }
  if (justCreated && justCreated.siteId === site.id) {
    ctx.key = justCreated.key
    ctx.revealed = true
  }
  const fresh = justCreated?.siteId === site.id
  justCreated = undefined

  const wrap = h('div', {class: 'site-view'})
  wrap.append(
    card('', ['site'], ctx, headerCard),
    card('Access key', ['keys', 'key'], ctx, (c) => keyCard(c, fresh)),
    card('Set up', ['site', 'keys', 'key'], ctx, setupCard),
    card('Allowed origins', ['site'], ctx, originsCard),
    agentsCard(ctx),
    sessionsCard(ctx),
    projectsCard(ctx),
    otherKeysCard(ctx),
  )
  void ctx.loadKeys()
  return wrap
}

/** A card whose body is rebuilt whenever one of `channels` fires. */
function card(
  title: string,
  channels: Channel[],
  ctx: Ctx,
  render: (ctx: Ctx) => Child[],
): HTMLElement {
  const el = h('section', {class: 'card'})
  const draw = () => {
    clear(el)
    if (title) el.append(h('h2', null, title))
    for (const c of render(ctx)) if (c) el.append(c)
  }
  for (const c of channels) ctx.subs[c].push(draw)
  draw()
  return el
}

function hasDefaultKey(ctx: Ctx): boolean {
  return !!ctx.key || !!ctx.keys?.some((k) => k.isDefault && !k.revokedAt)
}

// -- header

function headerCard(ctx: Ctx): Child[] {
  const {site} = ctx
  const nameRow = h('div', {class: 'row title-row'})
  const showName = () => {
    clear(nameRow)
    nameRow.append(
      h('h2', {class: 'site-title'}, site.name),
      btn('Rename', showEdit, 'small ghost'),
    )
  }
  const showEdit = () => {
    clear(nameRow)
    const input = h('input', {
      type: 'text',
      value: site.name,
      maxlength: VERSIONS_LIMITS.siteName,
      'aria-label': 'Site name',
    })
    const save = async () => {
      const n = input.value.trim()
      if (!n || n === site.name) return showName()
      const res = await api<{site: Site}>('PATCH', sitePath(site.id), {name: n})
      applySite(ctx, res.site)
      toast('Renamed')
    }
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') showName()
      if (ev.key === 'Enter') {
        ev.preventDefault()
        void save().catch(fail)
      }
    })
    nameRow.append(
      input,
      btn('Save', save, 'small primary'),
      btn('Cancel', showName, 'small ghost'),
    )
    input.focus()
    input.select()
  }
  showName()
  return [
    nameRow,
    h(
      'div',
      {class: 'row meta'},
      h('code', {class: 'mono'}, site.id),
      copyBtn(() => site.id, 'Site id copied'),
      h('span', {class: 'muted'}, 'Created ', timeEl(site.createdAt)),
    ),
  ]
}

function applySite(ctx: Ctx, site: Site) {
  ctx.site = site
  sites = sites.map((s) => (s.id === site.id ? site : s))
  renderSidebar()
  ctx.notify('site')
}

// -- access key

function keyCard(ctx: Ctx, fresh: boolean): Child[] {
  const out: Child[] = []
  out.push(
    h(
      'p',
      {class: 'muted'},
      'Everyone at Unseen uses this key for this site: it can save, preview, rename, delete and merge versions.',
    ),
  )
  if (fresh)
    out.push(
      h(
        'p',
        {class: 'note ok'},
        'Site created. Its access key is shown below.',
      ),
    )
  if (ctx.keys === undefined && !ctx.keyError && !ctx.key) {
    out.push(h('p', {class: 'muted'}, 'Loading…'))
    return out
  }
  if (!hasDefaultKey(ctx)) {
    out.push(
      h('p', null, 'This site has no default key.'),
      h(
        'div',
        {class: 'row'},
        btn(
          'Create key',
          async () => {
            const res = await api<{key: {key: string}}>(
              'POST',
              `${sitePath(ctx.site.id)}/default-key`,
            )
            ctx.key = res.key.key
            ctx.keyProblem = undefined
            ctx.revealed = true
            toast('Key created')
            await ctx.loadKeys()
            ctx.notify('key')
          },
          'primary',
        ),
      ),
    )
    if (ctx.keyProblem) out.push(h('p', {class: 'error-line'}, ctx.keyProblem))
    return out
  }
  const shown = ctx.revealed && ctx.key ? ctx.key : MASK
  out.push(
    h(
      'div',
      {class: 'row'},
      h('code', {class: 'keybox mono', 'aria-label': 'Access key'}, shown),
      btn(
        ctx.revealed ? 'Hide' : 'Show',
        async () => {
          if (!ctx.revealed) await ctx.ensureKey()
          ctx.revealed = !ctx.revealed
          ctx.notify('key')
        },
        'small',
      ),
      copyBtn(() => ctx.ensureKey(), 'Key copied'),
      confirmBtn(
        'Rotate key…',
        'Anyone using the current key will be asked for the new one.',
        'Rotate',
        async () => {
          const res = await api<{key: {key: string}}>(
            'POST',
            `${sitePath(ctx.site.id)}/default-key`,
          )
          ctx.key = res.key.key
          ctx.keyProblem = undefined
          ctx.revealed = true
          toast('Key rotated')
          await ctx.loadKeys()
          ctx.notify('key')
        },
        'small',
      ),
    ),
  )
  if (ctx.keyProblem) out.push(h('p', {class: 'error-line'}, ctx.keyProblem))
  return out
}

// -- set up

function snippet(
  title: string,
  note: string | undefined,
  text: (key: string) => string,
  ctx: Ctx,
  needsKey: boolean,
): HTMLElement {
  const display =
    !needsKey || (ctx.revealed && ctx.key) ? text(ctx.key ?? MASK) : text(MASK)
  return h(
    'div',
    {class: 'snippet'},
    h(
      'div',
      {class: 'row snippet-head'},
      h('strong', null, title),
      h('span', {class: 'spacer'}),
      copyBtn(
        async () => text(needsKey ? await ctx.ensureKey() : ''),
        'Copied',
      ),
    ),
    note ? h('p', {class: 'muted'}, note) : null,
    h('pre', {class: 'mono code'}, display),
  )
}

function setupCard(ctx: Ctx): Child[] {
  const {site} = ctx
  const endpointLine =
    API_BASE_TEXT !== DEFAULT_VERSIONS_ENDPOINT.replace(/\/+$/, '')
      ? `      endpoint: '${API_BASE_TEXT}',\n`
      : ''
  const studio = `import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'

studio.initialize({
  remoteVersions: {
    mode: import.meta.env.DEV ? 'dev' : 'remote',
    provider: httpVersionsProvider({
${endpointLine}      site: '${site.id}',
      devKey: import.meta.env.VITE_BACKSTAGE_KEY,
    }),
  },
})
`
  // A wildcard isn't an address anyone can open.
  const listed = (site.allowedOrigins ?? []).filter((o) => !isOriginPattern(o))
  const origins = listed.length ? listed : ['https://<your review site>']
  const out: Child[] = []
  if (!hasDefaultKey(ctx)) {
    out.push(h('p', {class: 'muted'}, 'Create the access key first.'))
  }
  out.push(
    snippet('Studio code', undefined, () => studio, ctx, false),
    snippet(
      '.env.local',
      'For developers. Keep this file out of git.',
      (k) => `VITE_BACKSTAGE_KEY=${k}\n`,
      ctx,
      true,
    ),
    snippet(
      'Reviewer link',
      'The key after # never reaches server logs; Studio stores it and removes it from the address bar.',
      (k) => origins.map((o) => `${o}/#backstage=${k}`).join('\n') + '\n',
      ctx,
      true,
    ),
  )
  return out
}

// -- origins

function originsCard(ctx: Ctx): Child[] {
  const {site} = ctx
  const body = h('div')
  const view = () => {
    clear(body)
    body.append(
      site.allowedOrigins?.length
        ? h(
            'ul',
            {class: 'origins mono'},
            ...site.allowedOrigins.map((o) => h('li', null, o)),
          )
        : h('p', null, 'Any origin'),
      h('div', {class: 'row'}, btn('Edit', edit, 'small')),
    )
  }
  const edit = () => {
    clear(body)
    const ta = h('textarea', {
      rows: 4,
      class: 'mono',
      spellcheck: false,
      value: (site.allowedOrigins ?? []).join('\n'),
      'aria-label': 'Allowed origins, one per line',
      placeholder: 'https://review.example.com',
    })
    const error = h('p', {class: 'error-line', role: 'alert'})
    body.append(
      ta,
      error,
      h(
        'div',
        {class: 'row'},
        btn(
          'Save',
          async () => {
            const parsed = parseOrigins(ta.value)
            if (parsed.error) {
              error.textContent = parsed.error
              return
            }
            error.textContent = ''
            const res = await api<{site: Site}>('PATCH', sitePath(site.id), {
              allowedOrigins: parsed.origins ?? [],
            })
            applySite(ctx, res.site)
            toast('Origins saved')
          },
          'primary small',
        ),
        btn('Cancel', view, 'small ghost'),
      ),
    )
    ta.focus()
  }
  view()
  return [
    h(
      'p',
      {class: 'muted'},
      "Only pages on these origins can use the key. Leave empty to allow any. http://localhost:* allows any local port, and https://deploy-preview-*--your-site.netlify.app allows one site's previews.",
    ),
    body,
  ]
}

// -- agents

function agentsCard(ctx: Ctx): HTMLElement {
  return card('Agents', ['site'], ctx, (c) => {
    const input = h('input', {
      type: 'checkbox',
      checked: !!c.site.mcpEnabled,
      'aria-label': "Let people's AI agents edit this site's open Studio tabs",
    })
    input.addEventListener('change', () => {
      const want = input.checked
      input.disabled = true
      api<{site: Site}>('PATCH', sitePath(c.site.id), {mcpEnabled: want})
        .then((res) => {
          applySite(c, res.site)
          toast(want ? 'Agents enabled' : 'Agents disabled')
        })
        .catch((e) => {
          input.checked = !want
          fail(e)
        })
        .finally(() => {
          input.disabled = false
        })
    })
    return [
      h(
        'label',
        {class: 'switch'},
        input,
        h(
          'span',
          null,
          "Let people's AI agents (e.g. Claude) edit this site's open Studio tabs",
        ),
      ),
      h(
        'p',
        {class: 'muted'},
        "Off by default. Agents only ever reach their own person's tabs. Studio sign-in needs the allowed origins listed above.",
      ),
    ]
  })
}

// -- studio sign-ins

function sessionsCard(ctx: Ctx): HTMLElement {
  const el = h('section', {class: 'card'})
  let sessions: SessionRow[] | undefined
  let error: string | undefined
  let unavailable = false

  const load = async () => {
    try {
      const res = await api<{sessions: SessionRow[]}>(
        'GET',
        `${sitePath(ctx.site.id)}/sessions`,
      )
      sessions = res.sessions
      error = undefined
      unavailable = false
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) unavailable = true
      else if (e instanceof ApiError && !e.handled) error = e.message
    }
    draw()
  }

  const draw = () => {
    clear(el)
    el.append(h('h2', null, 'Studio sign-ins'))
    if (unavailable)
      el.append(
        h(
          'p',
          {class: 'muted'},
          'Studio sign-in is not available on this server.',
        ),
      )
    else if (error) el.append(h('p', {class: 'error-line'}, error))
    else if (!sessions) el.append(h('p', {class: 'muted'}, 'Loading…'))
    else if (!sessions.length)
      el.append(h('p', {class: 'muted'}, 'Nobody is signed in to Studio.'))
    else
      el.append(
        table(
          ['Person', 'Origin', 'Signed in', 'Expires', ''],
          sessions.map((s) => [
            h(
              'span',
              null,
              s.person.name,
              ' ',
              h('span', {class: 'muted'}, s.person.email),
            ),
            h('span', {class: 'mono'}, s.origin),
            timeEl(s.createdAt),
            timeEl(s.expiresAt),
            confirmBtn(
              'Sign out',
              'Sign this person out?',
              'Sign out',
              async () => {
                await api(
                  'DELETE',
                  `${sitePath(ctx.site.id)}/sessions/${enc(s.id)}`,
                )
                toast('Signed out')
                await load()
              },
              'small',
            ),
          ]),
          'sessions',
        ),
      )
  }
  draw()
  void load()
  return el
}

// -- projects

function projectsCard(ctx: Ctx): HTMLElement {
  const el = h('section', {class: 'card'})
  let projects: ProjectRow[] | undefined
  let error: string | undefined
  let open: string | undefined

  const loadProjects = async () => {
    try {
      const res = await api<{projects: ProjectRow[]}>(
        'GET',
        `${sitePath(ctx.site.id)}/projects`,
      )
      projects = res.projects
      error = undefined
    } catch (e) {
      if (e instanceof ApiError && !e.handled) error = e.message
    }
    draw()
  }

  const draw = () => {
    clear(el)
    if (open !== undefined) {
      el.append(
        versionsView(ctx, open, () => {
          open = undefined
          draw()
          void loadProjects()
        }),
      )
      return
    }
    el.append(h('h2', null, 'Projects'))
    if (error) el.append(h('p', {class: 'error-line'}, error))
    else if (!projects) el.append(h('p', {class: 'muted'}, 'Loading…'))
    else if (!projects.length)
      el.append(
        h(
          'p',
          {class: 'muted'},
          'No versions saved yet. Projects appear here after their first save.',
        ),
      )
    else
      el.append(
        table(
          ['Project', 'Versions', 'Deleted', 'Last saved'],
          projects.map((p) => [
            h(
              'button',
              {
                type: 'button',
                class: 'link mono',
                onclick: () => {
                  open = p.projectId
                  draw()
                },
              },
              p.projectId,
            ),
            String(p.versions),
            String(p.deleted),
            timeEl(p.lastSavedAt),
          ]),
          'projects',
        ),
      )
  }
  draw()
  void loadProjects()
  return el
}

function versionsView(
  ctx: Ctx,
  projectId: string,
  back: () => void,
): HTMLElement {
  const wrap = h('div')
  let items: VersionRow[] | undefined
  let cursor: string | undefined
  let error: string | undefined
  const base = `sites/${enc(ctx.site.id)}/projects/${enc(projectId)}/versions`

  const load = async (more: boolean) => {
    try {
      const q = new URLSearchParams({deleted: 'include', limit: '100'})
      if (more && cursor) q.set('cursor', cursor)
      const res = await api<{items: VersionRow[]; cursor?: string}>(
        'GET',
        `${base}?${q}`,
      )
      items = more && items ? [...items, ...res.items] : res.items
      cursor = res.cursor
      error = undefined
    } catch (e) {
      if (e instanceof ApiError && !e.handled) error = e.message
    }
    draw()
  }

  const draw = () => {
    clear(wrap)
    wrap.append(
      h(
        'div',
        {class: 'row title-row'},
        btn('← Projects', back, 'small ghost'),
        h('h2', {class: 'mono'}, projectId),
      ),
    )
    if (error) wrap.append(h('p', {class: 'error-line'}, error))
    else if (!items) wrap.append(h('p', {class: 'muted'}, 'Loading…'))
    else if (!items.length)
      wrap.append(h('p', {class: 'muted'}, 'No versions.'))
    else {
      wrap.append(
        table(
          ['Label', 'Author', 'Saved', 'Status', ''],
          items.map((v) => [
            h('span', {class: v.deletedAt ? 'struck' : undefined}, v.label),
            v.author?.name ?? '–',
            timeEl(v.createdAt),
            h(
              'span',
              null,
              h('span', {class: `badge ${v.status}`}, v.status),
              v.deletedAt
                ? h(
                    'span',
                    {class: 'badge deleted', title: fullDate(v.deletedAt)},
                    'Deleted',
                  )
                : null,
            ),
            v.deletedAt
              ? btn(
                  'Restore',
                  async () => {
                    await api('POST', `${base}/${enc(v.id)}/restore`)
                    toast('Restored')
                    await load(false)
                  },
                  'small',
                )
              : confirmBtn(
                  'Delete',
                  'Delete this version?',
                  'Delete',
                  async () => {
                    await api('DELETE', `${base}/${enc(v.id)}`)
                    toast('Deleted (can be restored for 30 days)')
                    await load(false)
                  },
                  'small',
                ),
          ]),
          'versions',
        ),
      )
      if (cursor) wrap.append(btn('Load more', () => load(true), 'small'))
    }
  }
  draw()
  void load(false)
  return wrap
}

// -- other keys

function otherKeysCard(ctx: Ctx): HTMLElement {
  const details = h('details', {class: 'card'})
  const body = h('div')
  const summary = h('summary', null, 'Other keys')
  details.append(summary, body)
  let created: {name: string; key: string} | undefined
  const nameInput = h('input', {
    type: 'text',
    maxlength: VERSIONS_LIMITS.keyName,
    placeholder: 'Key name, e.g. CI',
    'aria-label': 'New key name',
  })

  const draw = () => {
    const keys = (ctx.keys ?? []).filter((k) => !k.isDefault)
    summary.textContent = ctx.keys
      ? `Other keys (${keys.length})`
      : 'Other keys'
    clear(body)
    body.append(
      h(
        'p',
        {class: 'muted'},
        'Named keys with the same access as the default key, for things like CI. Revoke one to cut it off.',
      ),
    )
    if (ctx.keyError) body.append(h('p', {class: 'error-line'}, ctx.keyError))
    else if (!ctx.keys) body.append(h('p', {class: 'muted'}, 'Loading…'))
    else if (!keys.length)
      body.append(h('p', {class: 'muted'}, 'No other keys.'))
    else
      body.append(
        table(
          ['Name', 'Id', 'Created', ''],
          keys.map((k) => [
            h(
              'span',
              null,
              k.name,
              k.revokedAt
                ? h('span', {class: 'badge deleted'}, 'Revoked')
                : null,
            ),
            h('code', {class: 'mono muted'}, k.id),
            timeEl(k.createdAt),
            k.revokedAt
              ? null
              : confirmBtn(
                  'Revoke',
                  'Revoke this key?',
                  'Revoke',
                  async () => {
                    await api(
                      'DELETE',
                      `${sitePath(ctx.site.id)}/keys/${enc(k.id)}`,
                    )
                    toast('Key revoked')
                    await ctx.loadKeys()
                  },
                  'small',
                ),
          ]),
          'keys',
        ),
      )
    if (created) {
      const c = created
      body.append(
        h(
          'div',
          {class: 'reveal'},
          h(
            'p',
            null,
            `Key "${c.name}" created. Copy it now: it won't be shown again.`,
          ),
          h(
            'div',
            {class: 'row'},
            h('code', {class: 'keybox mono'}, c.key),
            copyBtn(() => c.key, 'Key copied'),
            btn(
              'Done',
              () => {
                created = undefined
                draw()
              },
              'small ghost',
            ),
          ),
        ),
      )
    }
    const create = btn(
      'New key',
      async () => {
        const name = nameInput.value.trim()
        if (!name) {
          toast('Give the key a name.', true)
          return
        }
        const res = await api<{key: {name: string; key: string}}>(
          'POST',
          `${sitePath(ctx.site.id)}/keys`,
          {name},
        )
        created = {name: res.key.name, key: res.key.key}
        nameInput.value = ''
        await ctx.loadKeys()
      },
      'small primary',
    )
    body.append(h('div', {class: 'row new-key'}, nameInput, create))
  }
  ctx.subs.keys.push(draw)
  draw()
  return details
}

// ---------------------------------------------------------------- boot

const saved = sessionStorage.getItem(STORAGE_KEY)
if (saved) {
  adminKey = saved
  root.append(h('p', {class: 'muted pad'}, 'Loading…'))
  void (async () => {
    try {
      const res = await api<{sites: Site[]}>('GET', 'admin/sites')
      signedIn = true
      sites = res.sites
      showShell()
    } catch (e) {
      adminKey = ''
      sessionStorage.removeItem(STORAGE_KEY)
      const status = e instanceof ApiError ? e.status : 0
      showSignIn(
        status === 401 || status === 403
          ? 'Your admin key no longer works.'
          : e instanceof Error
            ? e.message
            : undefined,
      )
    }
  })()
} else {
  showSignIn()
}
