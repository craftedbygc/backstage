# Loading Studio from a URL param

Board ticket `mxzhv0khuz3sh`. Status: built. Ash chose the helper on 2026-12-23,
with `backstage` as the default param instead of `gui`.

Before this, a review site decided by itself when to load Studio, usually on
`?gui`. Three things were wrong with that:

- Every host writes its own check, and Studio's own code knows only the name
  `gui` (`remoteVersions/accessKey.ts`).
- Studio strips an access key from the address (`?gui=bs_site_…`), so after a
  reload, or a click to another page, the param is gone and Studio doesn't load.
- With `#gui=…`, the remote editor window (whose hash is replaced) fails the
  host's check too.

## Chosen: a helper; the host keeps the import

A new entry point, `@unseenco/backstage/studio-requested`: a few lines,
Apache-2.0, importing neither core nor Studio, so it works with full and Lite.

```ts
import {isStudioRequested} from '@unseenco/backstage/studio-requested'
import {getProject} from '@unseenco/backstage'
import state from './state.json'

if (import.meta.env.DEV || isStudioRequested({param: 'review'})) {
  const {default: studio} = await import('@unseenco/backstage/studio')
  studio.initialize()
  // studio.extend(…), as now
}

const project = getProject('Homepage', {state})
```

### Behaviour

| URL                                        | Result                                             |
| ------------------------------------------ | -------------------------------------------------- |
| no param, not seen in this tab             | `false`                                            |
| `?review`, `?review=1`, any other value    | `true`, remembered for this tab                    |
| `?review=bs_site_…` or `#review=bs_site_…` | the same; Studio then takes the key and strips it  |
| `?review=0`, `=false`, `=off`              | `false`, and forgotten                             |
| no param, seen earlier in this tab         | `true`: survives reloads and links within the site |
| remote editor or preview window            | `true`: the page that opened it has Studio         |

- **Param name:** `param`, default `'backstage'`. Matching is exact. In the hash
  it needs a value (`#backstage=1`), since a bare `#backstage` may be an anchor.
  It is set only here. Studio needs no copy of it: it takes a site key from any
  param whose value starts with `bs_site_`, instead of only from `gui`.
- **Default:** off. Nothing reads the URL unless the host calls the helper.
- **Remembering:** `sessionStorage`, so one tab, until it closes. Only a flag is
  stored, never the value, which may be a key. Blocked storage means the param
  has to stay in the URL.
- **On the server** it returns `false`.

### Why not an option on `studio.initialize()`

`studio.initialize({urlParam})` can only run after Studio has been downloaded,
which is what the param should prevent. It would also be a second place to set
the name.

## Can Studio load itself?

Yes, in two ways. Neither is better than the helper.

|                       | A. `loadStudio()` with the import inside our package                                     | B. The Vite plugin injects it                                                         |
| --------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Vite, webpack, Next   | Works: each makes a separate chunk from `import()`                                       | Vite only                                                                             |
| Remote sites          | Yes                                                                                      | The plugin runs in `vite dev` only; it would have to join production builds           |
| AGPL in the output    | Every production build that imports the loader contains the Studio chunk, fetched or not | None while it's dev only                                                              |
| Lite                  | Needs a second loader, or both Studios end up in the output                              | Needs an option                                                                       |
| Options, extensions   | Passed to a `setup(studio)` callback                                                     | Can't come from the Vite config (`rafDriver`, providers, extensions are live objects) |
| Before `getProject()` | Host still has to `await` it                                                             | Injected script runs first, but can't make the app wait for it                        |
| Server rendering      | Returns without loading                                                                  | Needs a hook per framework, since not all serve Vite's `index.html`                   |

A variant of A avoids its licence problem by taking the import from the host:

```ts
await loadStudio({
  param: 'review',
  studio: () => import('@unseenco/backstage/studio'),
  setup: (studio) => studio.initialize(),
})
```

It is the helper plus an `if`, for more API. The host's own `import()` also
keeps Studio's presence visible in the host's code, and lets an environment flag
remove it from a build altogether.

## Notes for hosts

- **Code splitting:** the bundler emits a Studio chunk whenever the `import()`
  can be reached. Visitors don't fetch it without the param, but it is deployed,
  and so distributed under the AGPL. Keep it out of the public site with a build
  flag: `if (import.meta.env.VITE_REVIEW && isStudioRequested())`. When the flag
  is false, the chunk isn't emitted.
- **Timing:** await the import and `studio.initialize()` before `getProject()`.
  With `{state}`, a project whose Studio comes late has already resolved `ready`
  from that state. Without `{state}` it throws after a second.
- **Next and other server rendering:** call it in the browser (an effect or a
  client-only component), not while rendering, or the server and browser markup
  differ.
- **Lite:** import `studio-lite` inside the `if` instead.

## Security

The param is a visibility switch, not access control: anyone can type it.
Reading and saving remote versions still needs a site key or sign-in, which the
versions server checks. The helper never stores, logs or returns the param's
value. Taking a key from any param only widens where a key is stripped from.
