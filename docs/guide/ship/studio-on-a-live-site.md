---
title: Studio on a live site
order: 3
---

# Studio on a live site

Put Studio on a deployed review site, so clients and designers can try changes
to the animation where it runs. In development you load it with a plain
`import.meta.env.DEV` check; on a live site you also need to decide who gets it.

## Load Studio from the URL

Load Studio only for people who ask for it, so other visitors never download it.
`isStudioRequested()` reads that from the URL. It is a tiny entry point of its
own, without core or Studio in it:

```ts
import { isStudioRequested } from '@unseenco/backstage/studio-requested'
import { getProject } from '@unseenco/backstage'
import state from './state.json'

if (import.meta.env.DEV || isStudioRequested()) {
  const { default: studio } = await import('@unseenco/backstage/studio')
  studio.initialize()
  // studio.extend(…)
}

const project = getProject('Homepage', { state })
```

| URL                                | Studio                                           |
| ---------------------------------- | ------------------------------------------------ |
| `?backstage`, or any value but off | On, and remembered in this browser tab           |
| `#backstage=1`                     | The same (a bare `#backstage` is only an anchor) |
| `?backstage=0`, `false` or `off`   | Off, and forgotten                               |
| No param                           | As it was in this tab; off in a new one          |

Because the tab remembers, Studio stays through reloads and links to other pages
of the site. For another name, pass `isStudioRequested({ param: 'review' })` and
use `?review`.

<DemoLink name="studio-on-request">
  A visitor's page without Studio. Add <code>?backstage</code> to its address to load it.
</DemoLink>

## Things to know

- **It isn't access control.** Anyone can add the param.
- **Load it before `getProject()`**, as above. A project with `{ state }` that
  gets Studio later has already resolved `ready`.
- **Your bundler puts Studio in a separate chunk.** Browsers fetch it only when
  asked, but it is deployed with the site, and Studio is AGPL. To leave it out
  of the public build altogether, add a flag the bundler can resolve. With
  `VITE_REVIEW=1` set only for the review site's build:

  ```ts
  if (
    import.meta.env.DEV ||
    (import.meta.env.VITE_REVIEW && isStudioRequested())
  ) {
    const { default: studio } = await import('@unseenco/backstage/studio')
    studio.initialize()
  }
  ```

- **Edits stay in that browser.** A live site has no dev server and no Publish.
  To get edits back, [export](./saving.md#export) the state there and send the
  file.
- **Server rendering (Next, Nuxt):** it returns `false` on a server, so call it
  in the browser (in an effect or a client-only component), not while rendering.
- **[Backstage Lite](../lite/index.md):** the same, importing
  `@unseenco/backstage/studio-lite` instead.
- **New reviewers get a tour:** Studio offers its
  [tour](../studio/index.md#take-the-tour) the first time someone opens it. To
  start it from your link, send `?backstage&backstage-tour`. To stop the offer,
  pass `tour: false` to `studio.initialize()`.
- **For visitors, not reviewers:** most pages want a
  [visitor panel](../build/visitor-panel.md), without Studio. See
  [which to use](../build/visitor-controls.md#which-to-use).
- **React Three Fiber:**
  `{(import.meta.env.DEV || isStudioRequested()) && <BackstageDevtools />}`.
