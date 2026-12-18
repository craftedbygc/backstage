# Dev server: saving state into your project

Studio keeps your edits in the browser. To ship them you need them in the JSON file your code passes to `getProject(id, {state})`. You can export that file by hand from Project details, or let the **Backstage dev server** write it for you.

With the dev server running, Studio shows a **Publish** button in the toolbar. It writes every changed project's state straight into its file, and the unsaved-changes dots clear. Project details also gets a **Save … to project** button.

The dev server only runs on your machine, while you develop. It is never part of a production build.

## 1. Map projects to files

Add `backstage.config.json` at the root of your app (the dev server looks for it in the folder it starts in, then each folder above):

```json
{
  "projects": {
    "Homepage": "src/backstage/homepage.json",
    "About": "src/backstage/about.json"
  }
}
```

Keys are the project ids you pass to `getProject()`. Paths are relative to the config file, must end in `.json`, and must stay inside the config file's folder.

Your code loads the same file:

```ts
import {getProject} from '@unseenco/backstage'
import state from './backstage/homepage.json'

const project = getProject('Homepage', {state})
```

## 2. Run the dev server

Pick whichever fits your setup. Studio finds the server by itself when the page is on `localhost`, `127.0.0.1` or a `*.localhost` / `*.local` host.

### Standalone (any framework)

Run it next to your app's dev server:

```sh
npx backstage dev
```

It listens on `http://127.0.0.1:4718` by default. To start both at once, use something like `concurrently`:

```json
{
  "scripts": {
    "dev": "concurrently \"vite\" \"backstage dev\""
  }
}
```

Options: `--port <n>`, `--config <path>`, `--origin <url>` (repeatable; extra page origins allowed to save, for pages not served from localhost) and `--token <secret>` (or `BACKSTAGE_DEV_TOKEN`).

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

The plugin is only active in `vite dev`. Writing a state file doesn't trigger a page reload, since Studio already has that state.

Nuxt:

```ts
// nuxt.config.ts
import {backstageDevServer} from '@unseenco/backstage/dev-server/vite'

export default defineNuxtConfig({
  vite: {plugins: [backstageDevServer()]},
})
```

### Next.js (App Router)

Next treats folders starting with `_` as private, so the route folder is spelled `%5F%5Fbackstage`:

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

`createDevStateHandler()` takes a web-standard `Request` and returns a `Response` (a 404 for paths outside `/__backstage`), so it also fits Hono, Bun, Deno and similar servers.

## 3. Publish

Change something in Studio and the Publish button gets an orange dot. Press it to write the file. The button shows a tick when it's done.

If the file changed on disk since the page loaded it (a `git pull`, a branch switch, another tab), Studio asks before replacing it.

If the dev server can't be reached when you press Publish, Studio downloads the state file instead.

## Studio options

```ts
studio.initialize({
  // omitted: look for a dev server only when the page is on localhost
  // true: always look, false: never (Publish stays hidden)
  devServer: {url: 'http://127.0.0.1:4718/__backstage', token: 'secret'},
})
```

## Security

The dev server writes files, so it only accepts requests that:

- reach it through a loopback or `*.localhost` host name (`allowedHosts` adds more),
- come from a page on a loopback origin, or one you allowed with `allowedOrigins` / `--origin`,
- carry the `x-backstage-dev: 1` header, which forces a CORS preflight for other sites,
- carry the token, when you set one,
- write a project listed in `backstage.config.json`, inside the config file's folder.

The standalone server only listens on `127.0.0.1`.

## Protocol

All routes live under `/__backstage`:

| Route | Does |
| --- | --- |
| `GET /health` | `{ok, name: 'backstage-dev-server', apiVersion, projects}` |
| `GET /state/:projectId` | the project's state file |
| `PUT /state/:projectId` | writes the body (pretty-printed) to the project's file; send `x-backstage-expect-revision` to get a `409` if the file changed on disk |
