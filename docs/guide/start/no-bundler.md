---
title: Add it to a page without a bundler
order: 6
---

# Add it to a page without a bundler

Animate a heading in a single HTML file, with no build step: a script tag,
Studio in the page, and at the end the same page playing your animation without
Studio. With a bundler, follow the [Quick start](./quick-start.md) instead.

## Get the two scripts

The `@unseenco/backstage` package ships ready-made builds that define a
`Backstage` global:

| File                 | Contains                                      |
| -------------------- | --------------------------------------------- |
| `core-and-studio.js` | `Backstage.core` and `Backstage.studio`       |
| `core-only.min.js`   | `Backstage.core` only, minified, for visitors |

Install the package somewhere and copy both files from
`node_modules/@unseenco/backstage/dist/browser-bundles/` next to your HTML file.

You can also load them from jsDelivr, with the version pinned:
`https://cdn.jsdelivr.net/npm/@unseenco/backstage@<version>/dist/browser-bundles/core-and-studio.js`.

## The page

Save this as `index.html` and open it in a browser:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Backstage without a bundler</title>
    <style>
      body {
        margin: 0;
        height: 100vh;
        display: grid;
        place-items: center;
        background: #111;
        color: #fff;
        font: 24px sans-serif;
      }
    </style>
  </head>
  <body>
    <h1 id="heading">Hello</h1>

    <script src="core-and-studio.js"></script>
    <script>
      const { core, studio } = Backstage
      studio.initialize()

      const project = core.getProject('HTML tutorial')
      const sheet = project.sheet('Intro')
      const heading = sheet.object('Heading', {
        y: 0,
        opacity: core.types.number(1, { range: [0, 1] }),
      })

      const element = document.getElementById('heading')
      heading.onValuesChange(({ y, opacity }) => {
        element.style.transform = `translateY(${y}px)`
        element.style.opacity = opacity
      })
    </script>
  </body>
</html>
```

A **project** holds your work, a **sheet** holds a timeline, and an **object**
holds the values you can edit. `onValuesChange` puts them on the page.

## Animate it

Studio is now on top of the page. `Alt`/`Option` + `\` hides and shows it.

1. Select **Heading** in the outline.
2. Right-click `y` in the Details pane → **Sequence**. It gets a row in the
   sequencer.
3. With the playhead at the start, click the diamond beside `y` to add a
   keyframe.
4. Click `2s` on the sequencer's ruler to move the playhead there, then set `y`
   to `-150`. That adds the second keyframe.
5. Press `Space` to play.

Your edits are kept in the browser, so reloading doesn't lose them. More in the
[Sequencer](../studio/sequencer.md).

## Ship it without Studio

1. Select the project, **HTML tutorial**, in the outline and press **Export HTML
   tutorial to JSON**. A JSON file downloads.
2. In `index.html`, change the script to `core-only.min.js`.
3. Replace the first three statements of your script, down to the `getProject`
   call, with these. Paste the whole contents of the file after `const state =`:

```js
const { core } = Backstage
const state = {/* paste the exported JSON here, braces included */}
const project = core.getProject('HTML tutorial', { state })
```

4. At the end of the script, play the sequence:

```js
project.ready.then(() => {
  sheet.sequence.play({ iterationCount: Infinity, range: [0, 2] })
})
```

The heading now moves on a loop, with no Studio. Don't read `Backstage.studio`
in this version: `core-only.min.js` has none, and shows an alert if you do.

The state is pasted into the page because a page opened from disk can't
`fetch()` a file. On a web server you can fetch the JSON instead and call
`getProject` once it has arrived.

To change the animation later, go back to `core-and-studio.js` and
`studio.initialize()`, keep `{ state }`, then export again.

## Next

- [Projects and state](../build/projects.md)
- [Prop types](../build/prop-types.md)
- [Playback](../build/playback.md)
