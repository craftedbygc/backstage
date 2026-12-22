# Dev server: saving state into your project

Studio keeps your edits in the browser. To ship them you need them in the JSON
file your code passes to `getProject(id, {state})`. You can export that file by
hand from Project details, or let the **Backstage dev server** write it for you.

With the dev server running, Studio shows a **Publish** button in the toolbar.
It writes every changed project's state straight into its file, and the
unsaved-changes dots clear. Project details also gets a **Save … to project**
button.

The dev server only runs on your machine, while you develop. It is never part of
a production build.

## Without a dev server

The dev server is optional. If you'd rather export state files by hand (say with
Backstage Lite, or a quick prototype), skip it and tell Studio not to look for
one:

```ts
studio.initialize({devServer: false})
```

Studio then makes no requests to `/__backstage` or port 4718, and hides Publish,
**Save … to project**, **Open state file** and the files-changed-on-disk prompt.
Export the JSON from Project details (or the outline in Backstage Lite) and load
it with `getProject(id, {state})`. You don't need `backstage.config.json`
either.

Leaving `devServer` out also works: Studio looks for a dev server on localhost
pages and shows nothing when it finds none. `false` just stops it looking.
Remote versions are separate and stay off unless you pass `remoteVersions`.

## 1. Map projects to files

Add `backstage.config.json` at the root of your app (the dev server looks for it
in the folder it starts in, then each folder above):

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
import {getProject} from '@unseenco/backstage'
import state from './backstage/homepage.json'

const project = getProject('Homepage', {state})
```

## 2. Run the dev server

Pick whichever fits your setup. Studio finds the server by itself when the page
is on `localhost`, `127.0.0.1` or a `*.localhost` / `*.local` host.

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

Options: `--port <n>`, `--config <path>`, `--origin <url>` (repeatable; extra
page origins allowed to save, for pages not served from localhost) and
`--token [secret]` (see [Require a token](#require-a-token)).

### Vite (and Nuxt, SvelteKit, Astro, Remix…)

Mount it on Vite's own dev server, so there's nothing extra to run:

```ts
// vite.config.ts
import {defineConfig} from 'vite'
import {backstageDevServer} from '@unseenco/backstage/dev-server/vite'

export default defineConfig({
  plugins: [backstageDevServer()],
})
```

The plugin is only active in `vite dev`. Writing a state file doesn't trigger a
page reload, since Studio already has that state.

Nuxt:

```ts
// nuxt.config.ts
import {backstageDevServer} from '@unseenco/backstage/dev-server/vite'

export default defineNuxtConfig({
  vite: {plugins: [backstageDevServer()]},
})
```

### Next.js (App Router)

Next treats folders starting with `_` as private, so the route folder is spelled
`%5F%5Fbackstage`:

```ts
// app/%5F%5Fbackstage/[...path]/route.ts
import {createDevStateHandler} from '@unseenco/backstage/dev-server'

const handler =
  process.env.NODE_ENV === 'development' ? createDevStateHandler() : null

const handle = (req: Request) =>
  handler ? handler(req) : new Response('Not found', {status: 404})

export {handle as GET, handle as PUT, handle as OPTIONS}
```

### Express / Connect / any Node server

```ts
import express from 'express'
import {createDevStateMiddleware} from '@unseenco/backstage/dev-server'

const app = express()
if (process.env.NODE_ENV !== 'production') {
  app.use(createDevStateMiddleware())
}
```

`createDevStateHandler()` takes a web-standard `Request` and returns a
`Response` (a 404 for paths outside `/__backstage`), so it also fits Hono, Bun,
Deno and similar servers.

## 3. Publish

Change something in Studio and the Publish button gets an orange dot. Press it
to write the file. The button shows a tick when it's done.

If the file changed on disk since the page loaded it (a `git pull`, a branch
switch, another tab), Studio asks before replacing it.

### Files that change on disk

Studio checks the dev server every few seconds while the page is visible. When a
state file changes outside Studio, for example after a `git pull`, Studio asks
whether to load it:

- **Load file** replaces Studio's state with the file's, in one step you can
  undo.
- **Keep my changes** keeps what you have. The next Publish writes it over the
  file.

If your app imports the state file through Vite, Vite reloads the page when the
file changes, so you won't see this question there.

### Backups

Before Publish replaces a state file, the dev server copies the old one to
`.backstage/backups/<projectId>/`, next to `backstage.config.json`, and keeps
the newest 10. The folder has its own `.gitignore`, so the backups are never
committed. Change the number with `--backups <n>` (or `backups: n` in the Vite
plugin and middleware options); `0` turns backups off.

If the dev server can't be reached when you press Publish, Studio downloads the
state file instead.

### Open in editor

Right-click a project in the outline and choose **Open state file**, or an
object and choose **Open in state file** to jump to its entry. The dev server
starts your editor, so this only appears while one is connected and the file
exists.

It uses, in order: `--editor <cmd>` (or `editor` in the Vite plugin and
middleware options), the `BACKSTAGE_EDITOR`, `LAUNCH_EDITOR`, `VISUAL` or
`EDITOR` variable (terminal editors such as vim are skipped), the editor whose
terminal started the server, then the first of Cursor, VS Code, Windsurf,
VSCodium, Zed, Sublime Text, WebStorm and IntelliJ found on your `PATH`.

## Studio options

```ts
studio.initialize({
  // omitted: look for a dev server only when the page is on localhost
  // true: always look, false: never (Publish stays hidden)
  devServer: {url: 'http://127.0.0.1:4718/__backstage', token: 'secret'},
})
```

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
  devServer: {token: import.meta.env.VITE_BACKSTAGE_DEV_TOKEN},
})
```

`.env.local` is ignored by git in most app templates; check yours. For a
framework with a different public prefix, pick the key with `--env-key`, e.g.
`--env-key NEXT_PUBLIC_BACKSTAGE_DEV_TOKEN` and
`process.env.NEXT_PUBLIC_BACKSTAGE_DEV_TOKEN`. You can also pass a fixed value
with `--token <secret>` or `BACKSTAGE_DEV_TOKEN`.

With the Vite plugin you don't need a token: the dev server is on the same
origin as your app.

If Studio's token is missing or wrong, Publish stays hidden and the browser
console says why.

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
  folder.

The standalone server only listens on `127.0.0.1`.

## Validate state files

State files are written by Studio, but people and coding agents sometimes edit
static values by hand. Check them with:

```sh
npx backstage validate                 # every project in backstage.config.json
npx backstage validate src/backstage/homepage.json
```

Errors name the JSON pointer of the bad value, for example
`/sheetsById/Main/sequencesById/default/length: must be ≥ 0`, and the command
exits non-zero, so it works in CI. Unknown properties are warnings. The dev
server runs the same check on every save and rejects invalid state with the same
messages.

The JSON Schema ships with the package as
`@unseenco/backstage/schema/project-state.json`. For completion and checks in VS
Code, map your state files to it in `.vscode/settings.json` (Studio rewrites the
file on save, so a `$schema` key inside it would not last):

```json
{
  "json.schemas": [
    {
      "fileMatch": ["src/backstage/*.json"],
      "url": "./node_modules/@unseenco/backstage/dist/schema/project-state.schema.json"
    }
  ]
}
```

From code, `validateProjectState(state)` from `@unseenco/backstage/dev-server`
returns `{ok, errors, warnings}`.

## Coding agents

Run this once from your project root, and again after upgrading:

```sh
npx backstage agents
```

It adds a marked block to `AGENTS.md` (creating the file if needed) that tells
coding agents such as Claude Code, Codex and Cursor to read
`node_modules/@unseenco/backstage/dist/docs/AGENTS.md` before writing Backstage
code. That file and the docs next to it match the installed version. If a
`CLAUDE.md` exists, it also adds `@AGENTS.md` to it. It also installs the
`backstage-studio` skill in `.claude/skills/backstage-studio/`, so Claude Code
knows how to [edit Studio over MCP](#connect-claude-code). Rerunning replaces
only the block and the skill.

- `--check` exits non-zero if the block is missing or names another version, for
  CI.
- `--print` prints the block without writing anything.

Installing the package never writes these files; `backstage dev` prints a
reminder while the block is missing.

The package also ships four workflow skills, in
`node_modules/@unseenco/backstage/skills/`: `backstage-setup`,
`backstage-threejs`, `backstage-extension` and `backstage-studio` (editing
Studio over MCP, below). Each one walks through a task and points to the docs
above. The block already points agents at them. To install all of them into an
agent's skill list, use `npx @tanstack/intent@latest install` or
`npx skills add ./node_modules/@unseenco/backstage/skills`.

## Connect Claude Code

The dev server can also be an MCP server: Claude Code reads the project open in
Studio and previews edits to it. It's off until you turn it on:

```ts
// vite.config.ts
backstageDevServer({mcp: true})
```

or `npx backstage dev --mcp` (or `mcp: true` in the middleware options). Then,
when the dev server starts, it prints the command to add it, for example:

```sh
claude mcp add --transport http backstage-local http://localhost:5173/__backstage/mcp --header "Authorization: Bearer <token>"
```

Run it once from your project. If Claude reports `backstage-local` as failed to
connect, the dev server isn't running. The token is made the first time MCP is on, and
kept in `.backstage/mcp-token`, next to `backstage.config.json` (the folder gets
its own `.gitignore`, so it isn't committed). Set `BACKSTAGE_MCP_TOKEN` to use
your own. The endpoint only takes requests with that token and without a browser
`Origin`, so web pages can't call it.

Then open the page with Studio and ask Claude for a change ("fade the title in
over half a second"). Claude's tools run in the Studio tab:

- An agent button shows in the toolbar once Claude has connected to the tab. Click
  it to **Disconnect** this tab, or to **Reconnect** it.
- Edits are a **preview**: a bar at the top counts them and says how many replace
  existing keyframes. Click it to list them. **Apply** keeps them as one undo
  step; **Discard** drops them. Claude can't apply, save or publish.
- You can **keep editing** during a preview, on Claude's keyframes too. Your own
  edits stay whether you apply or discard, and undo takes them back one at a time.
  A keyframe Claude added and you changed counts as yours, so Discard keeps it. If
  Claude removed a prop's animation and you then set its value, Discard brings the
  animation back with your value as a keyframe at the playhead.
- Claude can take a **screenshot** of the page, now or at a time you name, to see
  how its change looks. The tab has to be in view, but there's no permission
  prompt. Canvases (WebGL, WebGPU and 2D) are exact. The HTML around them is
  redrawn from its styles, and Studio's panels are left out. Claude is told what a
  screenshot couldn't show: embedded pages, for example, or images and videos from
  other origins without CORS. Passwords show as dots.
- Playhead moves, selections, screenshots and errors show briefly in the same
  place.

With several tabs open, Claude talks to the one focused last; its `listSessions`
and `useSession` tools pick another. When MCP is off, the server makes no token,
prints no command, doesn't serve `/mcp` or `/bridge`, and Studio shows no Claude
indicator. The `backstage-studio` skill (installed by `npx backstage agents`)
tells Claude how to use the tools.

## Protocol

All routes live under `/__backstage`:

| Route                   | Does                                                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`           | `{ok, name: 'backstage-dev-server', apiVersion, projects, revisions}`, where `revisions` maps each project to its file's latest revision (`null` if there's no file) |
| `GET /state/:projectId` | the project's state file                                                                                                                                             |
| `PUT /state/:projectId` | writes the body (pretty-printed) to the project's file; send `x-backstage-expect-revision` to get a `409` if the file changed on disk                                |
| `POST /open/:projectId` | opens the state file in the developer's editor; send `{sheetId, objectKey}` to jump to that object                                                                   |
| `POST /mcp`             | with `mcp: true`: MCP (streamable HTTP, JSON responses) for Claude Code; needs `Authorization: Bearer <token>` and no `Origin`                                       |
| `POST /bridge/*`        | Studio's side of the MCP relay: `poll` (long-poll for calls), `result`, `event`                                                                                      |

## API reference

[@unseenco/backstage/dev-server API](/api/backstage-dev-server) and
[@unseenco/backstage/dev-server/vite API](/api/backstage-dev-server-vite)
