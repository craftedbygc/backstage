---
title: Quick start
order: 2
---

# Quick start

Animate a heading: install Backstage, make a keyframed intro in Studio, save it
to your project and ship it. You need [Node.js](https://nodejs.org) 22.12 or
later.

::: info Working with a coding agent?

It can do all of this in your project:
[copy the setup prompt](./with-an-agent.md).

:::

## 1. Make a page

Skip this if you have a project that uses Vite.

```sh
npm create vite@latest my-page -- --template vanilla-ts
cd my-page
npm install
```

## 2. Install Backstage

```sh
npm install @unseenco/backstage
```

That's the only package. Everything else is a subpath of it.

## 3. Let Studio save to your project

Create `vite.config.ts`, or add the plugin to yours. It only runs in
development, and lets Studio write files.

```ts
import { backstageDevServer } from '@unseenco/backstage/dev-server/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [backstageDevServer()],
})
```

Then say which file each project is saved in, in `backstage.config.json` next to
it:

```json
{
  "projects": {
    "Home": "src/backstage/home.json"
  }
}
```

Not using Vite?
[Run the dev server on its own](../ship/dev-server.md#standalone-any-framework).

## 4. Declare what can move

Replace `src/main.ts` with:

```ts
import { getProject, types } from '@unseenco/backstage'

document.body.innerHTML = '<h1>Hello, stage</h1>'
const heading = document.querySelector('h1')!

// The editor, in development only.
if (import.meta.env.DEV) {
  const { default: studio } = await import('@unseenco/backstage/studio')
  studio.initialize()
}

const project = getProject('Home')
const sheet = project.sheet('Intro')

const title = sheet.object('Title', {
  y: types.number(0, { range: [-200, 200] }),
  opacity: types.number(1, { range: [0, 1] }),
  color: types.rgba({ r: 0.1, g: 0.1, b: 0.1, a: 1 }),
})

title.onValuesChange(({ y, opacity, color }) => {
  heading.style.transform = `translateY(${y}px)`
  heading.style.opacity = String(opacity)
  heading.style.color = color.toString()
})
```

- A **project** is what's saved in one file.
- A **sheet** is a group of objects that share a timeline.
- An **object** has props. `onValuesChange` runs when they change, whoever
  changed them.

## 5. Animate it in Studio

```sh
npm run dev
```

Open the page. Studio is on top of it.

1. Press **Title** in the outline on the left. Its props show in Details on the
   right. Drag **y**: the heading moves.
2. Right-click **y** and choose **Sequence**. It gets a row in the sequencer
   below. Do the same for **opacity**.
3. With the playhead at the start, set **y** to `80` and **opacity** to `0`.
4. Drag the playhead to 1 second, then set **y** to `0` and **opacity** to `1`.
   Each change makes a keyframe.
5. Press `Space` to play. Click the line between two keyframes to change its
   [easing](../studio/easing.md).

## 6. Save it

Press **Publish** in the toolbar. Studio writes `src/backstage/home.json`. Load
it in `src/main.ts`, and play the sequence when the page opens:

```ts
import state from './backstage/home.json'

const project = getProject('Home', { state })
```

```ts
project.ready.then(() => sheet.sequence.play())
```

Commit the file like any other. From now on, **Publish** updates it.

## 7. Ship it

```sh
npm run build
npm run preview
```

The built page plays the animation from the file. Studio isn't in it, because it
was only imported in development.

## Next

- [How it fits together](./how-it-fits-together.md): projects, sheets, objects
  and sequences in one page.
- [A tour of Studio](../studio/index.md).
- [Play on scroll](../build/scroll.md) instead of on load.
- [Prop types](../build/prop-types.md): colours, images, choices, groups.
- [Let an agent make changes](../agents/index.md) in the Studio you have open.
