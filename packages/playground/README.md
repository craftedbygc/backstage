# The playground

The playground is the quickest way to hack on the internals of Backstage. It
uses Vite (see [./vite.config.ts](./vite.config.ts)) to build all the related
packages from source in one go, so you _don't_ have to run a bunch of build
commands separately to start developing.

## Directory structure

```
src/
  index.html, index.tsx, home/ <---- the index page.
  kit/                         <---- what demos share: page shell, palette, props, dragging.

  shared/                      <---- demos committed to the repo.
    [demo-name]/
      index.html               <---- entry page, with the demo's metadata.
      index.ts                 <---- the script it loads.
      state.json               <---- saved state, if the demo starts with some.
      preview.jpg              <---- its picture on the index page.

  personal/                    <---- your own demos (gitignored).
    [demo-name]/index.html     <---- needs no metadata.

  tests/                       <---- pages for manual testing, not on the index page
                                    (make the folder if you need it).
    [demo-name]/index.html
```

## How to use the playground

Simply run `yarn run serve` in this folder to start the dev server.

### Production-style preview (with Studio)

Dev (`yarn serve` / `yarn playground`) resolves `@unseenco/backstage` from
monorepo **source**. To preview the playground MPA against **built package
output** (same as consumers get from npm), with Studio on each demo page:

```bash
yarn cli build
cd packages/playground
yarn build:dist
yarn preview
```

Open `http://localhost:8082/playground/` and navigate to a demo (e.g.
`/playground/shared/prop-types/`). The default `yarn build` still bundles from
source for Netlify deploy previews.

You can also set `PLAYGROUND_USE_DIST=1` (or `--mode playground-dist`) when
building.

Demos are at `/shared/<name>/` and `/personal/<name>/`. The index page reads the
list when the dev server starts, so restart it after adding one.

## Adding a shared demo

One demo per feature. Before adding one, check whether an existing demo could
show it.

1. Copy the `<head>` of another demo's `index.html` and fill in its metadata.
   `src/demoEntries.test.ts` checks it:
   - `<title>`: the demo's name, then ` · Backstage.js playground`. The folder
     has the same name: `Three.js scenes` is in `threejs-scenes`.
   - `description`: one sentence, shown on the card.
   - `playground:group`: a heading from `DEMO_GROUPS` in `src/home/demoList.ts`.
     `Internal` is for tools, which need no preview.
   - `playground:order`: position within the group.
   - `playground:docs`: page of the guide, such as `manual/sheets`.
2. Initialise Studio with `demoStudio()` from `src/kit/demoStudio.ts` and give
   it the id you pass to `getProject()`: the demo's title. Every demo is its own
   project, with its own saved versions and its own edits in the browser, and
   the test checks that no two share an id. If the demo has a `state.json`, add
   it to `backstage.config.json` so Publish can write it. `remote-versions`
   keeps its versions in the browser (`src/kit/browserVersions.ts`), so visitors
   need no account; `?server` uses the versions server instead.
3. Call `mountDemoShell()` from `src/kit/demoShell.ts`. It takes `studio` as an
   option, so it works with `studio-lite` too. The page fills the window behind
   Studio, and there are three places for a demo's content:
   - `canvas` or `backdrop`: the whole page. Centre the picture on
     `shell.freeArea()`, which docked mode and a hidden Studio change.
   - `markup`: the gap between Studio's panels (the whole docked page), for text
     that has to stay readable. Size it with `cqw` and `cqh`.
   - `shell.addFrame(width, height)`: a box with a fixed design size that scales
     to fit. `breakout` says how far it reaches under the panels, and `portrait`
     gives it another size for phones.
4. Give it a sequence, and `addPlayback()` from `src/kit/playback.ts` to play
   it. That also handles reduced motion.
5. Use the `--pg-*` colours from `src/kit/palette.ts` for controls; the demo
   itself can look like anything. Keep styles in strings: a `.css` file would
   add a CSS asset to the build.
6. Take `preview.jpg` with Studio hidden (Alt + backslash) and the caption
   hidden: 880×440, JPEG. Showcase cards are larger, so theirs are 1320×660.

### Props an agent can work with

AI agents edit a demo through its props alone
([Studio over MCP](../../docs/guide/ship/dev-server.md)). They can't read its
code, so whatever isn't a prop can't change, and the name is all they have to go
on.

- One object for each thing on the page, named the way you would say it:
  `Page / Headline`, `Studio light / Rim`. Not one object with everything in it.
- Use the groups in `src/kit/props.ts` and `src/kit/threeProps.ts` (`textProps`,
  `placeProps`, `materialProps`, `addGrade`…), so `size`, `weight` and `color`
  mean the same in every demo.
- Also expose what makes a big difference: counts, patterns, shapes, the
  background, camera and lights. A light at power 0 costs nothing.
- Give every number a range worth exploring. Add a label only for a unit or a
  precondition: `glass (needs metalness 0)`.
- Defaults are the design. Adding props must not change the picture.
