# The playground

The playground is the quickest way to hack on the internals of Backstage. It uses a build setup (see the live-reload esbuild server in [./devEnv/build.ts](./devEnv/build.ts)) that builds all the related packages in one go, so you _don't_ have to run a bunch of build commands separately to start developing.

## Directory structure

```
src/
  index.html, index.tsx, home/ <---- the index page.
  kit/                         <---- what demos share: page shell, palette, dragging.

  shared/                      <---- demos committed to the repo.
    [demo-name]/
      index.html               <---- entry page, with the demo's metadata.
      index.ts                 <---- the script it loads.
      state.json               <---- saved state, if the demo starts with some.
      preview.jpg              <---- its picture on the index page.

  personal/                    <---- your own demos (gitignored).
    [demo-name]/index.html     <---- needs no metadata.

  tests/                       <---- pages for manual testing, not on the index page.
    [demo-name]/index.html
```

## How to use the playground

Simply run `yarn run serve` in this folder to start the dev server.

### Production-style preview (with Studio)

Dev (`yarn serve` / `yarn playground`) resolves `@unseenco/backstage` from monorepo **source**. To preview the playground MPA against **built package output** (same as consumers get from npm), with Studio on each demo page:

```bash
yarn cli build
cd packages/playground
yarn build:dist
yarn preview
```

Open `http://localhost:8082/playground/` and navigate to a demo (e.g. `/playground/shared/prop-types/`). The default `yarn build` still bundles from source for Netlify deploy previews.

You can also set `PLAYGROUND_USE_DIST=1` (or `--mode playground-dist`) when building.

Demos are at `/shared/<name>/` and `/personal/<name>/`. The index page reads the list when the dev server starts, so restart it after adding one.

## Adding a shared demo

One demo per feature. Before adding one, check whether an existing demo could show it.

1. Copy the `<head>` of another demo's `index.html` and fill in its metadata. `src/demoEntries.test.ts` checks it:
   - `<title>`: the demo's name, then ` · Backstage.js playground`. The folder has the same name: `Three.js scenes` is in `threejs-scenes`.
   - `description`: one sentence, shown on the card.
   - `playground:group`: a heading from `DEMO_GROUPS` in `src/home/demoList.ts`. `Internal` is for tools, which need no preview.
   - `playground:order`: position within the group.
   - `playground:docs`: page of the guide, such as `manual/sheets`.
2. Call `mountDemoShell()` from `src/kit/demoShell.ts`. It adds the title, the description and buttons, and keeps the demo in the space between Studio's floating panels. It takes `studio` as an option, so it works with `studio-lite` too.
3. Use the `--pg-*` colours from `src/kit/palette.ts`. Keep styles in strings: a `.css` file would add a CSS asset to the build.
4. Take `preview.jpg` with Studio hidden (Alt + backslash) and the caption hidden: 880×440, JPEG.
