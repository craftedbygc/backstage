# Backstage.js docs site

[VitePress](https://vitepress.dev/), at `/docs/` on the site. The hand-written
guide is `docs/guide/`, the API reference is generated, and `docs/changelog.md`
includes the root `CHANGELOG.md`.

```bash
yarn docs:dev      # the site, with live reload
yarn playground    # beside it, for the live demos
yarn docs:build    # what CI runs; also finds dead links
```

## Changing the app? Change its page

| You changed                                     | Do                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| A shortcut, setting, MCP tool or command's help | `yarn docs:sync`                                                   |
| How part of Studio looks                        | `yarn docs:screenshots`, or `yarn docs:screenshots <name>` for one |
| Studio's colours, radii or fonts                | Nothing: the site reads Studio's own tokens                        |
| A public export or option                       | Its page in the table below; the API page writes itself            |
| A demo's name                                   | The pages the test lists                                           |

`yarn test devEnv` fails when a synced list is behind, a link or its heading is
gone, a demo or picture doesn't exist, or no page mentions a public export.

| Source                                               | Pages in `docs/guide/`                            |
| ---------------------------------------------------- | ------------------------------------------------- |
| `backstage/core/`                                    | `build/`                                          |
| `backstage/studio/src/` panels, sequencer, toolbars  | `studio/`                                         |
| `backstage/studio/src/BackstageStudio.ts`, `panes/`  | `extend/`, `reference/studio-options`             |
| `backstage/studio/src/remoteVersions/`, `devServer/` | `ship/`                                           |
| `backstage/studio/src/ai/`                           | `agents/`                                         |
| `backstage/core-lite/`, `backstage/studio-lite/`     | `lite/`                                           |
| `packages/threejs/`, `gsap/`, `animejs/`, `react/`   | `integrations/`, `studio/viewport`                |
| `packages/dev-server/`                               | `ship/dev-server`, `agents/`, `reference/`        |
| `packages/server/`                                   | `ship/versions-server`, `agents/edit-a-live-site` |
| `packages/backstage/skills/`                         | `agents/writing-code`                             |

## Adding a page

Make a file in one of the sections' folders. Its frontmatter puts it in the
sidebar; sections are listed in `devEnv/guideSections.ts`.

```md
---
title: Easing
order: 5
---

# Easing
```

## Hidden pages

`hidden: true` under `order` in a page's frontmatter keeps the page at its
address but out of the sidebar, search, `llms.txt` and the npm package, and asks
search engines not to list it. `yarn test devEnv` fails when anything that isn't
hidden links to it.

Versions aren't released yet, so these are hidden: `ship/versions-setup`,
`ship/versions-server`, `ship/reviewing`, `ship/merging-versions` and
`agents/edit-a-live-site`. To release them, follow "Showing versions again" in
`planning/docs-site.md`.

## Writing

- Start with what the reader gets or does, in one or two sentences. No "In this
  guide we will".
- Short sentences and plain words. Use the names Studio shows, in **bold**.
- `studio/` pages are for people who edit and don't code: no code except a link
  to the page that has it. `build/` pages are for developers. Two pages on the
  same feature link to each other near the top.
- Show code that runs as it is, with its imports. TypeScript, no semicolons,
  spaces inside braces (`{ x: 0 }`), unlike the source. Prettier does code
  blocks; do inline code and comments by hand. A test checks them.
- One page per topic. Say a thing once and link to it from elsewhere.
- Link to other pages with relative paths and `.md`:
  `[Scroll](../build/scroll.md)`.
- Leave blank lines after `::: info` and before the closing `:::`, or Prettier
  joins them.

### Demos and pictures

```md
<Demo name="sequencing" panes="sequencer" />
<DemoLink name="gsap-page-mode">Scroll to take the lens apart.</DemoLink>
<Shot name="graph-editor" alt="The graph editor with one curve selected" />
```

`name` is the demo's folder in `packages/playground/src/shared/`.

`<Demo>` runs a playground demo in the page, with the real Studio in it. It
starts by itself when it scrolls into view, so use at most one a page, where
trying it is the explanation. `panes` lists what to show of Studio: `outline`,
`details`, `sequencer`; give `details` an object with `select="Sheet::Object"`.

`<DemoLink>` is a card that opens a demo in a new tab, for a page that scrolls,
a second example, or a demo that runs in another page already. Its text says
what to look for; without it, the demo's description shows. `query` adds to the
address: `query="scroll=lenis"`.

`<Shot>` shows a picture from `docs/shots/`. The scenes are in
`devEnv/docsScreenshots/shots.ts`; the script opens the playground in a hidden
browser and takes them again. Only Studio's panes are in the file, on a
transparent background: the backdrop and the shadow are CSS (`.shot-tray` in
`.vitepress/theme/style.css`), so changing those needs no new pictures.

Go easy on them: one demo or card is enough for most pages, a page never shows
the same one twice (a test checks), and a card has to show something the page
can't. For a passing mention, link to the demo in the text.

`<CopyPrompt label="Copy the setup prompt">` puts a button on a `text` code
block that copies it, for prompts to paste into an agent.

Demos and pictures wider than the text stick out by the same on both sides, over
"On this page".

## How it is built

- **Look.** VitePress's default theme, restyled in `.vitepress/theme/`.
  `studioTokensPlugin.ts` runs Studio's `styles/tokens.ts` for the colours,
  radii and fonts.
- **Sidebar.** `.vitepress/sidebar.ts`, from the pages' frontmatter.
- **For agents.** The same pages ship in the npm package (`dist/docs`), and as
  `llms.txt` and `llms-full.txt` on the site (`devEnv/agentDocs.ts`).
- **API reference.** Each package's `build:api-json` runs api-extractor, and
  `docs/scripts/generate-api-reference.mjs` turns the result into `docs/api/`
  (not in git; made again by every build).

`yarn build:site` puts the docs in `deploy/docs/` and the playground in
`deploy/playground/`, which is what Netlify publishes (`netlify.toml`), for the
site and for deploy previews.
