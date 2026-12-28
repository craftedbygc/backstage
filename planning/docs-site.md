# Docs site

**Status:** built on the `worktree-docs-site` branch, all of the plan Ash
approved on 2026-12-28. How to keep it up to date:
[docs/README.md](../docs/README.md).

Decided with Ash: old URLs don't redirect, since the site isn't public yet, and
the docs describe **Request publish** as live.

## What was wrong

- **One flat list.** "Manual" has 24 pages in one level: code topics, Studio
  how-tos, servers and agents side by side. Nothing says who a page is for.
- **Entry points don't lead anywhere.** Home, Guides overview, Manual overview
  and Getting started overview are four link lists. The HTML tutorial can't be
  finished: it tells people to build the browser bundles from this repo, and its
  imports don't run in the file it has them make. The Three.js one depends on an
  outside Theatre.js-era sample repo.
- **Nobody learns Studio.** There isn't one picture. Studio's UI is spread over
  about 15 pages; `studio.md` mixes it with code options and URL loading.
- **Agents are scattered.** Writing code with an agent is in `coding-agents`,
  editing a local Studio is at the end of `dev-server`, editing a live site is
  under access keys in `remote-versions`. Nothing says what an agent can do.
- **Very long pages:** `threejs` 623 lines, `studio` 520, `dev-server` 517,
  `remote-versions` 483.

## Structure

Sections follow what the reader is doing. All pages stay under `docs/guide/`, so
the docs shipped in the npm package, `llms.txt` and Context7 keep working.

**Top nav**, styled as the playground's: name and version · search · Guide ·
Studio · Agents · API · Changelog · Demos and GitHub

| Section          | For                  | Pages                                                                                                                                                                                                                                        |
| ---------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Start**        | everyone             | What is Backstage (with a live demo) · Quick start (one path, from install to shipped) · How it fits together · Add it to: Three.js, React Three Fiber, a page without a bundler · Start with an agent                                       |
| **Studio**       | anyone editing       | Tour (annotated picture) · Outline and selection · Editing props · Sequencer · Easing · Graph editor · Animation clips · Camera paths · Adding objects · Variants · Phone and tablet preview · 3D viewport · Settings and layout · Shortcuts |
| **Build**        | developers           | Projects · Sheets · Objects and reading values · Prop types · Shared objects · Linked props · Playback · Variants · Scroll · Object factories · Assets · Lifecycle · Advanced                                                                |
| **Integrations** | developers           | Three.js: set up, objects and materials, cameras, devtools · React Three Fiber · React hooks · GSAP · Anime.js · Lenis                                                                                                                       |
| **Agents**       | anyone with an agent | Overview (which route is yours) · Writing Backstage code · Editing Studio on your machine · Editing a live site · What an agent can do (tools, limits, Apply and Discard)                                                                    |
| **Ship**         | teams                | Saving and shipping · Dev server · Loading Studio on a live site · Versions for reviewers · Merging versions · Running a versions server                                                                                                     |
| **Extend**       | extension authors    | Scripting Studio · Details buttons · Panes and toolbars                                                                                                                                                                                      |
| **Lite**         | Lite users           | Overview and choosing · Set up · Three.js · Moving to full                                                                                                                                                                                   |
| **Reference**    | lookup               | Command line · `backstage.config.json` · `studio.initialize()` options · API (generated) · Changelog                                                                                                                                         |

- **Studio and Build are separate on purpose.** A designer never has to read
  code, and pages on the same feature link to each other at the top.
- The agent index, `dist/docs/AGENTS.md`, lists a section's files on one line to
  stay under its 10 KB.

## Look

VitePress stays. Its default theme takes Studio's look through CSS, and custom
parts are Vue components. Starlight or Fumadocs would mean rebuilding the API,
`llms.txt` and shipped-docs pipelines for nothing we need.

- `studioTokensPlugin.ts` runs Studio's own `styles/tokens.ts`, so the site has
  no copy of the colours, radii or fonts and follows Studio when they change.
- Dark only, because Studio is.

## Live demos and pictures

`<Demo name="sequencing" panes="sequencer" />` runs a playground demo in the
page with the real Studio, showing only the panes the page is about. It starts
when it scrolls into view and stops when it has gone, unless someone clicked in
it. Phones, and people who ask for less motion, get a **Try it here** button.
Each run starts clean and never touches edits made in the full demo.

- **Live** where trying it is the explanation, one a page at most.
- **Pictures** where it isn't: the tour, dialogs, publishing, versions, the
  agent bar, the 3D tools. They are cut out on a transparent background, so the
  backdrop and the shadow are CSS.
- **A card** (`<DemoLink>`) where a page scrolls or needs the whole window. It
  opens the demo in a new tab. Used sparingly, never for the same demo twice on
  a page.

Live demos and pictures are wider than the text, over the "On this page" column,
which fades while they pass.

## Keeping it up to date

1. **Lists come from the code.** Shortcuts, settings, MCP tools and command-line
   flags are written into their pages by `yarn docs:sync`, from the definitions
   Studio and the dev server use. A test fails when a page is behind.
2. **Pictures are retaken by a script.** `yarn docs:screenshots` opens demos in
   set states and saves every picture again (Playwright is already installed).
3. **The sidebar comes from the files.** A page's frontmatter has its title and
   order, so a new page is one new file.
4. **Tests** check that demos named in pages exist, that docs links in the
   source resolve, and that each public export is mentioned or listed as
   internal.
5. **`AGENTS.md`** says which page goes with which part of the source, so agents
   change both together.

## Showing versions again

Versions (saved versions, the versions server, reviewing, agents on a live site)
are hidden from the docs until they're released. To show them:

1. Take `hidden: true` out of the five pages listed in `docs/README.md`.
2. Put the links and passages back: `planning/docs-versions.patch` holds what
   was taken out of the guide, home page and agent header. Try
   `git apply --3way planning/docs-versions.patch`, and copy by hand what no
   longer fits.
3. Delete `docs/scripts/hide-unreleased-api.mjs` and
   `docs/.vitepress/hideUnreleased.ts`, with their calls.
4. Give the `remote-versions` demo its docs link back:
   `<meta name="playground:docs" content="ship/versions-setup" />`.
5. Take the `toggleVersions` filter out of `devEnv/docsSync/docsSync.test.ts`,
   and mention versions for `ship` in `devEnv/guideSections.ts`.
6. Mention the connector in the `backstage-studio` skill, and access keys in
   `backstage-setup`.
7. Run `yarn docs:sync`, then `yarn test devEnv`.
