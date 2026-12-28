# Dev server: saving state into your project

Studio keeps your edits in the browser. To ship them you need them in the JSON
file your code passes to `getProject(id, {state})`. You can export that file by
hand from Project details, or let the **Backstage dev server** write it for you.

With the dev server running, the toolbar's **Publish** button writes every
changed project's state straight into its file, and the unsaved-changes count
and dots clear. Project details also gets a **Save … to project** button.

The dev server only runs on your machine, while you develop. It is never part of
a production build.

## Without a dev server

The dev server is optional. If you'd rather export state files by hand (say with
Backstage Lite, or a quick prototype), skip it and tell Studio not to look for
one:

```ts
studio.initialize({devServer: false})
```

Studio then makes no requests to `/__backstage` or port 4718, and hides **Save …
to project**, **Open state file** and the files-changed-on-disk prompt. On a
localhost page **Publish** stays, but downloads the state file instead of
writing it. [Versions on this computer](#versions-on-this-computer) go too. On
any other host (staging, production) Publish never shows. Export the JSON from
Project details (or the outline in Backstage Lite) and load it with
`getProject(id, {state})`. You don't need `backstage.config.json` either.

Leaving `devServer` out also works: Studio looks for a dev server on localhost
pages and shows nothing when it finds none. `false` just stops it looking.
[Remote versions](./remote-versions.md) are separate and stay off unless you
pass `remoteVersions`.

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

### Project settings

The same file can hold a few Studio settings, shared by everyone on the project.
Change them in Studio's [Settings](./studio.md#project-settings), or by hand:

```json
{
  "projects": {"Homepage": "src/backstage/homepage.json"},
  "settings": {
    "accentHex": "#c026d3",
    "collapseOutlineFolders": true,
    "numberPrecision": 2,
    "previewSizes": {
      "Phone": {"width": 375, "height": 812},
      "Laptop": {"width": 1280, "height": 800}
    },
    "easePresets": {
      "Soft land": [0.2, 0.9, 0.3, 1.1],
      "Card pop": {"type": "spring", "bounce": 0.4},
      "Drop": {"type": "bounce", "count": 3, "height": 0.5}
    }
  }
}
```

`previewSizes` are the sizes of the
[phone and tablet preview](./studio.md#phone-and-tablet-preview), by name.
`Phone` and `Tablet` change the ones Studio has, other names add to them. Sides
are whole numbers from 200 to 4000.

All are optional. Studio reads them from the dev server, so they only apply
where one is running; for a deployed site, pass `accentHex` and
`collapseOutlineFolders` to `studio.initialize()`. A value passed there wins
over the one in this file.

`easePresets` holds [your own eases](./sequences.md#your-own-presets), each
under a name of up to 40 characters. Studio saves them here, and coding agents
can use them by name. A bezier is four numbers, `[x1, y1, x2, y2]`, with `x1`
and `x2` from 0 to 1. A spring takes a `bounce` from 0 to 0.95. A bounce takes a
whole `count` from 1 to 8 and a `height` above 0 and up to 0.95. A bad preset is
skipped and reported; the others still load.

Studio reads this file only through the dev server. On a deployed site, pass the
presets in code:

```ts
import config from '../backstage.config.json'

studio.initialize({easePresets: config.settings.easePresets})
```

When you change one in Studio, the dev server only touches the `settings` block:
the rest of the file keeps its content and formatting. If you pass the config to
the dev server in code instead of using a file, Studio shows these settings but
can't change them.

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

Change something in Studio and the toolbar shows **N unsaved changes** next to
Publish (click it to [review and revert changes](./studio.md#unsaved-changes)).
Press **Publish** and confirm to write the file. The button shows a tick and
**Published** when it's done.

A project you create without `state` has nothing to compare against, so it shows
no unsaved count or dots. **Publish** still writes its first state file once it
has edits (and is in `backstage.config.json`). Pass that file to `getProject()`
from then on. If the file already exists, Studio asks before replacing it.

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

### Versions on this computer

Trying a few ideas? Press **Save version** in the toolbar to keep the current
state under a name, then carry on. It needs nothing but the dev server: no
account, no key and no options. Saving a version never changes your state file.

**Versions** in the right-hand pane lists them:

- **Preview** shows a version on the page without touching your edits.
- **Use this version** makes it your current state, in one step you can undo. If
  you've published since you saved it, **Merge…** comes first, so you can keep
  the newer work too.
- **Rename**, **Delete** (with **Undo**) and **Download JSON**.

A version holds Studio's values and animation, not your code. If the page's code
has changed since, values for objects that no longer exist do nothing.

Versions are files in `.backstage/versions/`, next to `backstage.config.json`,
which git ignores. So only you see them, they don't follow you to another clone
or git worktree, and `git clean -fdx` deletes them. The project has to be in
`backstage.config.json`. Deleted ones are removed for good after 30 days.

To show versions to other people, add
[remote versions](./remote-versions.md#versions-on-this-computer).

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
  // true: always look, false: never (Publish then only downloads)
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

After a git merge, `npx backstage resolve` fixes the conflict in
`revisionHistory`; see [Merge branches](./saving-state.md#merge-branches).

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

`npx backstage agents` points coding agents at the docs that ship with the
package and installs the `backstage-studio` skill, so Claude Code knows how to
[edit Studio over MCP](#connect-claude-code). `npx backstage validate` lets
agents check state files they edit. See [Coding agents](./coding-agents.md).

## Connect Claude Code

The dev server can also be an MCP server: Claude Code reads the project open in
Studio and previews edits to it. It's off until you turn it on:

```ts
// vite.config.ts
backstageDevServer({mcp: true})
```

or `npx backstage dev --mcp` (or `mcp: true` in the middleware options). When
the dev server starts and Claude Code doesn't have it yet, it asks in the
terminal whether to add it. Answer `y` and press Enter, then start a new Claude
Code session. If you answer `n`, it doesn't ask again in that project.

Without a terminal to ask in (a script or an agent started the server), it
prints a command to run instead, with your config file and your server's
address:

```sh
npx backstage mcp add --config /path/to/backstage.config.json --url http://localhost:5173/__backstage/mcp
```

Both run `claude mcp add` for you, which saves the server as `backstage-local`
in your own Claude Code settings, for this repository only. If the `claude`
command isn't on your PATH, the full `claude mcp add` command is printed. With
the middleware (Next.js, Express), nothing is printed, so run that command
yourself.

Once it's added, the server says nothing more about it unless something no
longer matches:

- **The token is an old one**, for example after deleting `.backstage/`. It
  offers to update it.
- **Claude Code has another address**, because the port changed or another
  Backstage server had the port first. It says whether a server is running at
  the old address. Restart on that port, or let it switch Claude Code to this
  one.

It only ever changes the `backstage-local` entry. An entry you added under
another name stays as it is, and if adding fails, the old `backstage-local` is
put back.

Over HTTPS (Vite's `server.https`), Claude Code connects only if it trusts the
certificate, so the server explains that instead of asking. For a self-signed or
mkcert certificate, set `NODE_EXTRA_CA_CERTS` to the certificate authority's
file where you start Claude Code, then run the command.

Git worktrees share one entry with their main checkout, so Claude Code edits the
server you switched to last.

If Claude reports `backstage-local` as failed to connect, the dev server isn't
running. The token is made the first time MCP is on, and kept in
`.backstage/mcp-token`, next to `backstage.config.json` (the folder gets its own
`.gitignore`, so it isn't committed). Set `BACKSTAGE_MCP_TOKEN` to use your own.
The endpoint only takes requests with that token and without a browser `Origin`,
so web pages can't call it.

Then open the page with Studio and ask Claude for a change ("fade the title in
over half a second"). Claude's tools run in the Studio tab:

- An agent button shows in the toolbar once Claude has connected to the tab.
  Click it to **Disconnect** this tab, or to **Reconnect** it.
- The button also shows, as **Agent disconnected**, when a dev server that had
  MCP on stops answering. Click it to see how to start it again. **Hide** puts
  the button away until Studio next finds a dev server with MCP on.
- Edits are a **preview**: a bar at the top counts them and says how many
  replace existing keyframes. Click it to list them. **Apply** keeps them as one
  undo step; **Discard** drops them. Claude can't apply, save or publish.
- The [unsaved changes dialog](./studio.md#unsaved-changes) tags the changes an
  agent made, until you edit them yourself.
- You can **keep editing** during a preview, on Claude's keyframes too. Your own
  edits stay whether you apply or discard, and undo takes them back one at a
  time. A keyframe Claude added and you changed counts as yours, so Discard
  keeps it. If Claude removed a prop's animation and you then set its value,
  Discard brings the animation back with your value as a keyframe at the
  playhead.
- Claude can take a **screenshot** of the page, now or at a time you name, to
  see how its change looks. The tab has to be in view, but there's no permission
  prompt. Canvases (WebGL, WebGPU and 2D) are exact. The HTML around them is
  redrawn from its styles, and Studio's panels are left out. With the
  [phone and tablet preview](./studio.md#phone-and-tablet-preview) open, it's
  still of the full-size page. Claude is told what a screenshot couldn't show:
  embedded pages, for example, or images and videos from other origins without
  CORS. Passwords show as dots.
- On a sheet with [variants](./sheet-variants.md), Claude reads and edits the
  one Studio shows, and can switch to another. The first time it changes an
  object in a variant other than `default`, it adds the object to that variant,
  as **Override in variant** does. Discard takes that back too.
- Claude can reuse an animation with an [animation clip](./animation-clips.md)
  instead of copying keyframes, and it's told which other objects play an
  animation it edits.
- Claude can change a [camera path](./camera-paths.md) ("fly higher", "look at
  the statue from 3 to 6 seconds", "wait at the third point") and put an object
  on one. A path itself has to be in your code first.
- Playhead moves, selections, screenshots and errors show briefly in the same
  place.

On a [Backstage Lite](../backstage-lite/index.md) page Claude can read and set
static values; its animation tools say that they don't work there.

With several tabs open, Claude talks to the one focused last; its `listSessions`
and `useSession` tools pick another. When MCP is off, the server makes no token,
doesn't ask about Claude Code, doesn't serve `/mcp` or `/bridge`, and Studio
shows no Claude indicator. The `backstage-studio` skill (installed by
`npx backstage agents`) tells Claude how to use the tools.

## Protocol

All routes live under `/__backstage`:

| Route                      | Does                                                                                                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`              | `{ok, name: 'backstage-dev-server', apiVersion, projects, revisions}`, where `revisions` maps each project to its file's latest revision (`null` if there's no file). Also `files` (each project's path), `settings`, `settingsWritable`, and `versions: true` when it keeps versions |
| `GET /state/:projectId`    | the project's state file                                                                                                                                                                                                                                                              |
| `PUT /state/:projectId`    | writes the body (one keyframe per line) to the project's file; send `x-backstage-expect-revision` to get a `409` if the file changed on disk                                                                                                                                          |
| `PUT /settings`            | changes the config file's `settings`: send `{accentHex?, collapseOutlineFolders?, numberPrecision?, previewSizes?, easePresets?}`, with `null` to remove one. `easePresets` merges by name: `{"Card pop": null}` deletes that preset                                                  |
| `POST /open/:projectId`    | opens the state file in the developer's editor; send `{sheetId, objectKey}` to jump to that object                                                                                                                                                                                    |
| `/versions/:projectId`     | versions on this computer: `GET` lists them, newest first; `POST` saves one                                                                                                                                                                                                           |
| `/versions/:projectId/:id` | `GET` one with its state, `PATCH` its `label`, `note` or `status`, `DELETE` it; `POST` to `…/:id/restore` undoes a delete for 30 days                                                                                                                                                 |
| `POST /mcp`                | with `mcp: true`: MCP (streamable HTTP, JSON responses) for Claude Code; needs `Authorization: Bearer <token>` and no `Origin`                                                                                                                                                        |
| `POST /bridge/*`           | Studio's side of the MCP relay: `poll` (long-poll for calls), `result`, `event`                                                                                                                                                                                                       |

## API reference

[@unseenco/backstage/dev-server API](/api/backstage-dev-server) and
[@unseenco/backstage/dev-server/vite API](/api/backstage-dev-server-vite)
