---
title: Dev server
order: 2
---

# Dev server

The dev server lets Studio write state files into your project. With it running,
the toolbar's **Publish** button writes each changed project straight into its
file, and Project details gets a **Save … to project** button. It also connects
[coding agents](../agents/edit-on-your-machine.md) to Studio.

It only runs on your machine, while you develop. It is never part of a
production build. For what saving means, see [Saving and shipping](./saving.md).

## Without a dev server

The dev server is optional. If you'd rather export state files by hand (say with
Backstage Lite, or a quick prototype), skip it and tell Studio not to look for
one:

```ts
studio.initialize({ devServer: false })
```

Studio then makes no requests to `/__backstage` or port 4718, and hides **Save …
to project**, **Open state file** and the files-changed-on-disk prompt. On a
localhost page **Publish** stays, but downloads the state file. On any other
host (staging, production) Publish never shows without a dev server. Export the
JSON from Project details and load it with `getProject(id, { state })`. You
don't need `backstage.config.json` either.

Leaving `devServer` out also works: Studio looks for a dev server on local pages
and shows nothing when it finds none. `false` just stops it looking.

## 1. Map projects to files

Add [`backstage.config.json`](../reference/config-file.md) at the root of your
app. The dev server looks for it in the folder it starts in, then each folder
above:

```json
{
  "projects": {
    "Homepage": "src/backstage/homepage.json",
    "About": "src/backstage/about.json"
  }
}
```

Keys are the project ids you pass to `getProject()`. Paths are relative to the
config file, must end in `.json`, and must stay inside the config file's folder.

Your code loads the same file:

```ts
import { getProject } from '@unseenco/backstage'
import state from './backstage/homepage.json'

const project = getProject('Homepage', { state })
```

## 2. Run the dev server

Pick whichever fits your setup. Studio finds the server by itself when the page
is on `localhost`, `127.0.0.1` or a `*.localhost` host.

It also looks from a `*.local` page, but the server refuses that name until you
allow it: `--origin http://myapp.local:3000` for the standalone server, or
`allowedHosts: ['myapp.local']` in the Vite plugin or middleware. When the
server refuses a page, Studio usually says so in the browser console, with the
option to add. On any other host, pass `devServer: true` (or a URL) as well.

### Standalone (any framework)

Run it next to your app's dev server:

```sh
npx backstage dev
```

It listens on `http://127.0.0.1:4718` by default. To start both at once, use
something like `concurrently`:

```json
{
  "scripts": {
    "dev": "concurrently \"vite\" \"backstage dev\""
  }
}
```

Its options are under [Command line](../reference/cli.md#backstage-dev).

### Vite (and Nuxt, SvelteKit, Astro, Remix…)

Mount it on Vite's own dev server, so there's nothing extra to run:

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { backstageDevServer } from '@unseenco/backstage/dev-server/vite'

export default defineConfig({
  plugins: [backstageDevServer()],
})
```

The plugin is only active in `vite dev`. Writing a state file doesn't trigger a
page reload, since Studio already has that state.

Nuxt:

```ts
// nuxt.config.ts
import { backstageDevServer } from '@unseenco/backstage/dev-server/vite'

export default defineNuxtConfig({
  vite: { plugins: [backstageDevServer()] },
})
```

### Next.js (App Router)

Next treats folders starting with `_` as private, so the route folder is spelled
`%5F%5Fbackstage`:

```ts
// app/%5F%5Fbackstage/[...path]/route.ts
import { createDevStateHandler } from '@unseenco/backstage/dev-server'

const handler =
  process.env.NODE_ENV === 'development' ? createDevStateHandler() : null

const handle = (req: Request) =>
  handler ? handler(req) : new Response('Not found', { status: 404 })

export {
  handle as GET,
  handle as PUT,
  handle as POST,
  handle as PATCH,
  handle as DELETE,
  handle as OPTIONS,
}
```

### Express / Connect / any Node server

```ts
import express from 'express'
import { createDevStateMiddleware } from '@unseenco/backstage/dev-server'

const app = express()
if (process.env.NODE_ENV !== 'production') {
  app.use(createDevStateMiddleware())
}
```

Mount it before any body parser: it reads the request body itself.

`createDevStateHandler()` takes a web-standard `Request` and returns a
`Response` (a 404 for paths outside `/__backstage`), so it also fits Hono, Bun,
Deno and similar servers.

## 3. Publish

Change something in Studio and the toolbar shows **N unsaved changes** (click it
to [review and revert changes](./saving.md#unsaved-changes)). Press **Publish**
and confirm to write the file. The button shows a tick and **Published** when
it's done.

A project you create without `state` has nothing to compare against, so it shows
no unsaved count or dots. **Publish** still writes its first state file once it
has edits, if it's in `backstage.config.json`. Pass that file to `getProject()`
from then on. If the file already exists, Studio asks before replacing it.

If the file changed on disk since the page loaded it (a `git pull`, a branch
switch, another tab), Studio asks before replacing it.

If the dev server can't be reached when you press Publish, Studio downloads the
state file instead.

### Files that change on disk

Studio checks the dev server every few seconds while the page is visible. When a
state file changes outside Studio, for example after a `git pull`, Studio asks
whether to load it:

- **Load file** replaces Studio's state with the file's, in one step you can
  undo.
- **Keep my changes** (**Not now** if you have no changes) keeps what you have.
  The next Publish writes it over the file.

If your app imports the state file through Vite, Vite reloads the page when the
file changes, so you won't see this question there.

### Backups

Before Publish replaces a state file, the dev server copies the old one to
`.backstage/backups/<projectId>/`, next to `backstage.config.json`, and keeps
the newest 10. The folder has its own `.gitignore`, so the backups are never
committed. Change the number with `--backups <n>` or the `backups` option; `0`
turns backups off.

### Open in editor

Right-click a project in the outline and choose **Open state file**, or an
object and choose **Open in state file** to jump to its entry. The dev server
starts your editor, so this only appears while one is connected and the file
exists.

It uses, in order: `--editor <cmd>` (or the `editor` option), the
`BACKSTAGE_EDITOR`, `LAUNCH_EDITOR`, `VISUAL` or `EDITOR` variable (terminal
editors such as vim are skipped), the editor whose terminal started the server,
then the first of Cursor, VS Code, Windsurf, VSCodium, Zed, Sublime Text,
WebStorm and IntelliJ found on your `PATH`.

## Options

`backstageDevServer()`, `createDevStateHandler()` and
`createDevStateMiddleware()` take the same options, all optional:

| Option           | Does                                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `configFile`     | The config file to read. Default: the nearest `backstage.config.json` from `cwd` upwards.                                                                                                  |
| `config`         | The config as an object, instead of a file. Studio can't change its settings.                                                                                                              |
| `root`           | Folder the config's paths are relative to, and must stay inside. Default: the config file's folder (`cwd` with `config`).                                                                  |
| `cwd`            | Where to start looking for the config file. Default: the process's folder; Vite's root in the plugin.                                                                                      |
| `basePath`       | Where the routes live. Default: `/__backstage`. If you change it, give Studio the new URL in `devServer: { url }`.                                                                         |
| `allowedOrigins` | Extra page origins that may call the server.                                                                                                                                               |
| `allowedHosts`   | Extra host names the server answers to (their pages are allowed too).                                                                                                                      |
| `token`          | Every request from a page must carry it: [Require a token](#require-a-token).                                                                                                              |
| `maxBodyBytes`   | Largest request accepted. Default: 32 MiB.                                                                                                                                                 |
| `onWrite`        | Called with `(absolutePath, projectId)` after a state file is written.                                                                                                                     |
| `backups`        | Earlier copies of each state file to keep. Default: 10.                                                                                                                                    |
| `editor`         | Editor command for [Open in editor](#open-in-editor).                                                                                                                                      |
| `launchEditor`   | Your own `(file, line, column)` function to open files, or `false` to turn Open in editor off.                                                                                             |
| `mcp`            | `true` lets an agent edit open Studio tabs over MCP. `{ token }` sets the token it must send, instead of the saved one. Set-up: [Edit on your machine](../agents/edit-on-your-machine.md). |

## Studio options

`devServer` in `studio.initialize()` says where to look:

| `devServer`      | Studio                                                                             |
| ---------------- | ---------------------------------------------------------------------------------- |
| omitted          | looks only when the page is local                                                  |
| `true`           | always looks, on the page's own origin and then port 4718                          |
| `false`          | never looks                                                                        |
| `{ url, token }` | uses this server; `url` includes `/__backstage`. Leave it out to pass only `token` |

## Require a token

The standalone server accepts any page on a loopback origin. To also require a
secret, so another app on `localhost` can't write your files, start it with
`--token` and no value:

```sh
npx backstage dev --token
```

The first time, it generates a token and saves it as `VITE_BACKSTAGE_DEV_TOKEN`
in `.env.local`, next to `backstage.config.json`. Later runs reuse it. Your app
hands it to Studio:

```ts
studio.initialize({
  devServer: { token: import.meta.env.VITE_BACKSTAGE_DEV_TOKEN },
})
```

`.env.local` is ignored by git in most app templates; check yours. For a
framework with a different public prefix, pick the key with `--env-key`, e.g.
`--env-key NEXT_PUBLIC_BACKSTAGE_DEV_TOKEN` and
`process.env.NEXT_PUBLIC_BACKSTAGE_DEV_TOKEN`. You can also pass a fixed value
with `--token <secret>` or `BACKSTAGE_DEV_TOKEN`.

With the Vite plugin you don't need a token: the dev server is on the same
origin as your app.

If Studio's token is missing or wrong, Studio can't connect, so Publish only
downloads the state file, and the browser console says why.

## Security

The dev server writes files, so it only accepts requests that:

- reach it through a loopback or `*.localhost` host name (`allowedHosts` adds
  more),
- come from a page on a loopback origin, or one you allowed with
  `allowedOrigins` / `--origin`,
- carry the `x-backstage-dev: 1` header, which forces a CORS preflight for other
  sites,
- carry the token, when you set one,
- write a project listed in `backstage.config.json`, inside the config file's
  folder, or a known setting with a valid value in `backstage.config.json`
  itself.

The standalone server only listens on `127.0.0.1`.

The MCP endpoint is different: it refuses every browser request and needs its
own token.

## Node API

`@unseenco/backstage/dev-server` also exports:

| Export                                          | Does                                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| `toNodeMiddleware(handler, options)`            | Adapts a handler to Node's `(req, res, next)`. Options: `basePath`, `maxBodyBytes`.   |
| `createDevStateMiddleware(options)`             | `createDevStateHandler` and `toNodeMiddleware` in one.                                |
| `findConfigFile(dir)`                           | The nearest `backstage.config.json` in `dir` or above, or `undefined`.                |
| `loadConfig({ cwd, configFile, inline, root })` | Reads and checks the config: `{ ok, config, root, file }`, or `{ ok: false, error }`. |
| `validateProjectState(state)`                   | Checks a parsed state file: `{ ok, errors, warnings }`.                               |
| `formatStateProblems(problems)`                 | Those errors or warnings as text, one per line.                                       |
| `projectStateSchema`                            | The JSON Schema of a state file.                                                      |

## Protocol

All routes live under `/__backstage`:

| Route                   | Does                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`           | `{ ok, name: 'backstage-dev-server', apiVersion, projects, revisions }`, where `revisions` maps each project to its file's latest revision (`null` if there's no file). Also `files` (each project's path), `settings` and `settingsWritable`    |
| `GET /state/:projectId` | the project's state file                                                                                                                                                                                                                         |
| `PUT /state/:projectId` | writes the body (one keyframe per line) to the project's file; send `x-backstage-expect-revision` to get a `409` if the file changed on disk                                                                                                     |
| `PUT /settings`         | changes the config file's `settings`: send `{ accentHex?, collapseOutlineFolders?, numberPrecision?, previewSizes?, easePresets?, theme? }`, with `null` to remove one. `easePresets` merges by name: `{ "Card pop": null }` deletes that preset |
| `POST /open/:projectId` | opens the state file in the developer's editor; send `{ sheetId, objectKey }` to jump to that object                                                                                                                                             |
| `POST /mcp`             | with `mcp` on: MCP (streamable HTTP, JSON responses) for an agent; needs `Authorization: Bearer <token>` and no `Origin`                                                                                                                         |
| `POST /bridge/*`        | Studio's side of the MCP relay: `poll` (long-poll for calls), `result`, `event`                                                                                                                                                                  |

## API reference

[@unseenco/backstage/dev-server API](/api/backstage-dev-server) and
[@unseenco/backstage/dev-server/vite API](/api/backstage-dev-server-vite)
