# Authoring extensions

Studio extensions add toolbar items, panes, and custom editing tools. The API is
**experimental** and may change.

## Register an extension

```ts
import studio, {definePane} from '@unseenco/backstage/studio'

studio.extend({
  id: 'my-extension',
  toolbars: {
    global: (set) => {
      set([
        {
          type: 'Icon',
          title: 'Hello',
          svgSource: '<svg>...</svg>',
          onClick: hello,
        },
        {type: 'Pane', pane: 'my-notes'},
      ])
      return () => {} // cleanup: runs when the toolbar is torn down
    },
  },
  panes: [
    definePane({
      class: 'my-notes',
      title: 'Notes',
      icon: '<svg>...</svg>',
      defaultState: {text: ''},
      mount({node, pane, signal}) {
        const field = document.createElement('textarea')
        field.className = 'bs-input'
        field.value = pane.state.text
        field.addEventListener(
          'input',
          () => pane.setState({text: field.value}),
          {signal},
        )
        node.append(field)
      },
    }),
  ],
})
```

A toolbar function must return a cleanup function. Call `set()` again whenever
the items change. `studio.extend()` returns a function that removes the
extension. When hot-reloading, pass
`studio.extend(extension, {reconfigure: true})`, because registering the same
`id` twice throws. Open panes then mount again, with their state.

## Toolbar items

| `type`   | Shows                                 | Key fields                                                                                                            |
| -------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `Icon`   | an icon button                        | `svgSource`, `title` (tooltip), `onClick`, `selected`                                                                 |
| `Switch` | a segmented control                   | `value`, `onChange`, `options: [{value, label, svgSource}]`                                                           |
| `Pane`   | a button that opens and closes a pane | `pane` (its `class`)                                                                                                  |
| `Flyout` | a button that opens a menu            | `label`, `title`, `items: [{label, onClick, showUnsavedIndicator, checked, separatorBefore}]`, `showUnsavedIndicator` |

```ts
set([
  {
    type: 'Flyout',
    label: 'Scenes',
    title: 'Switch scene',
    items: scenes.map((s) => ({label: s.name, onClick: () => load(s)})),
  },
])
```

Flyout items can also set `checked` and `separatorBefore`. When an item defines
`checked`, it shows a check column (`true` = ticked) and is announced as a menu
checkbox; every item in that flyout then reserves the column so labels align.
`separatorBefore: true` draws a divider above the item.

```ts
items: [
  {label: 'Grid', checked: showGrid, onClick: toggleGrid},
  {label: 'Axes', checked: showAxes, onClick: toggleAxes},
  {label: 'Reset view', separatorBefore: true, onClick: resetView},
]
```

A flyout's `label` is a **string**. Studio bundles its own React (19), separate
from your app's, so it can't render a React element your app created; an untyped
extension that passes one gets the `title` instead, with a console warning.

## Panes

A `Pane` toolbar item opens and closes a pane. You can also do it from code,
once Studio is initialized:

```ts
const pane = studio.panes.open('my-notes') // or focuses it, if it's open
pane.title = 'Notes: scene 1'
pane.close()

studio.panes.toggle('my-notes')
studio.panes.list() // the open panes
studio.panes.onChange((panes) => {}) // now, and when one opens or closes
```

| Definition field  |                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `class`           | The pane's permanent id, 3 or more characters. Saved layouts refer to it, so rename `title` instead. |
| `title`, `icon`   | Shown in its bar and on its toolbar button. `icon` is SVG source.                                    |
| `defaultSize`     | `{width, height}` in pixels. With `height: 'auto'` it's as tall as its content.                      |
| `minSize`         | The smallest a floating pane can be. Default 220 × 120.                                              |
| `defaultPosition` | `'left'` (beside the outline), `'right'` (beside the details) or `'center'`.                         |
| `defaultState`    | What `pane.state` starts as.                                                                         |
| `multiple`        | Allow several at once.                                                                               |
| `styles`          | `'page'` to use your page's CSS. See [below](#using-your-page-s-css).                                |

In docked mode, panes sit in a column between your page and Details, as tabs
when there are several. The first button in the column's bar floats a pane over
the page, and **Dock beside Details** in the pane's bar puts it back. Studio
remembers which. A docked pane can be narrower than its `minSize`, down to 220
pixels, so let the content wrap or scroll.

### Rendering

`mount` gets a plain, empty DOM `node`. Render into it with anything, including
your app's own React. Studio's React never touches it.

```ts
mount({node}) {
  const root = createRoot(node)
  root.render(<MyPane />)
  return () => root.unmount()
}
```

Return a cleanup function if there's anything to clean up. `signal` aborts at
the same time, so listeners and fetches that take it need nothing more. `mount`
can be async, to `import()` a heavy pane when it opens.

If `mount` throws, the pane shows the error, with a Reload button. Studio and
the other panes carry on.

### State

**A pane is mounted only while it's on screen.** Closing it, showing another
docked tab, hiding Studio, switching between docked and floating, and hot reload
all unmount it. Keep what must survive that, such as a search query or an open
tab, in `pane.state`:

```ts
pane.setState({text: 'hello'}) // changes only the keys you pass
const stop = pane.onStateChange((state) => {})
```

State is JSON, saved in this browser with Studio's layout. It isn't part of the
project, and changing it isn't an undo step. A pane gets it back when it's
opened again, except `multiple` panes, which lose it when they close. Keep it
small: it shares localStorage with projects' unsaved changes, and Studio warns
above 100 KB. For values your team should share, use a sheet object.

### Showing props

`studio.ui.renderProp()` renders a prop as the details pane shows it, with its
keyframe controls, editor and right-click menu. It's experimental.

```ts
const removers = [box.props.position, box.props.opacity].map((prop) => {
  const row = document.createElement('div')
  node.append(row)
  return studio.ui.renderProp(prop, row)
})
return () => removers.forEach((remove) => remove())
```

A compound prop shows everything in it, and `box.props` shows the whole object.
Props you render one after another are spaced as in the details pane. It works
anywhere on your page, not only in panes.

### Good to know

- **Keyboard:** Studio ignores key presses in text fields, and any your code
  calls `preventDefault()` on. Others can trigger its shortcuts, such as Space
  to play.
- **UI scale:** people can scale Studio's UI. In a pane,
  `getBoundingClientRect()` and pointer events are in screen pixels, but
  `offsetWidth` and the styles you set are not.
- **Popups:** a menu or dialog that your UI library adds to `document.body` sits
  under Studio. Give it the pane's `node` as its container.
- **Remote mode:** the remote editor window runs its own copy of your page, with
  its own panes. What you do in one window's pane doesn't show in the other.

## Looking like Studio

By default a pane's `node` is inside Studio's shadow root, where your page's CSS
doesn't reach it. Use Studio's classes and tokens, or a `<style>` element in the
pane.

The classes work on plain HTML, in any framework:

| Class                 | For                                  | States and variants                                                                       |
| --------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `bs-button`           | `<button>`                           | `data-variant="primary"`, `ghost`, `quiet` or `danger`; `aria-pressed="true"`; `disabled` |
| `bs-icon-button`      | `<button>` with only an SVG in it    | `data-size="sm"`; `aria-pressed="true"`; `disabled`                                       |
| `bs-input`            | `<input>`, `<textarea>`, `<select>`  | `data-error`; `disabled`                                                                  |
| `bs-segmented`        | the box around a set of options      |                                                                                           |
| `bs-segmented-option` | each `<button>` in it                | `aria-pressed="true"`                                                                     |
| `bs-row`              | a row in a list or tree              | `aria-selected="true"`                                                                    |
| `bs-section`          | a small heading                      |                                                                                           |
| `bs-scroll`           | a box that scrolls; give it a height |                                                                                           |

```ts
mount({node}) {
  const button = document.createElement('button')
  button.className = 'bs-button'
  button.textContent = 'Shuffle'
  button.addEventListener('click', shuffle)
  node.append(button)
}
```

For anything else, these custom properties are supported. They follow the
person's accent colour and settings. Studio has more `--studio-*` properties,
but the others can change in any release.

|                       |                                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Surfaces              | `--studio-panel`, `--studio-field`, `--studio-chip`, `--studio-hover`, `--studio-press`                                       |
| Text, strongest first | `--studio-text`, `--studio-text-2`, `--studio-text-3`, `--studio-text-4`                                                      |
| Lines                 | `--studio-line`, `--studio-line-soft`, `--studio-line-strong`                                                                 |
| Accent                | `--studio-accent`, `--studio-accent-ink` (text on it), `--studio-accent-text`, `--studio-accent-soft`, `--studio-accent-line` |
| Status                | `--studio-danger`, `--studio-danger-soft`, `--studio-ok`, `--studio-unsaved`                                                  |
| Shape and size        | `--studio-radius`, `--studio-r-sm`, `--studio-ctl` (control height), `--studio-tree-row` (row height)                         |
| Type                  | `--studio-font`, `--studio-mono`, `--studio-fs`, `--studio-fs-sm`, `--studio-fs-mono`, `--studio-lh`                          |
| Motion                | `--studio-t-fast`, `--studio-ease`                                                                                            |

## Using your page's CSS

Set `styles: 'page'` in the definition and the pane's `node` is in your page's
own DOM instead, shown inside the pane. Tailwind, CSS modules and CSS-in-JS then
work as in the rest of your app. Your page's global rules apply too, and the
`bs-*` classes don't. Studio's custom properties, font and text colour still do.

## Playground

`/shared/studio-api/` has two panes: a pattern map, and a shuffler that uses the
page's own CSS and `studio.ui.renderProp()`.

## Concepts

- **Global toolbar** — top-left; extension controls sit after Studio's own
  capsule (Outline, Sequencer, Dock panels, Page size, Open in remote mode).
- **Selection** — `studio.selection`, `studio.onSelectionChange(fn)` and
  `studio.setSelection([...])`, for gizmos tied to sheet objects. People can
  select several objects; the one they clicked last comes last.
- **Details buttons** — `studio.addDetailsButtons(target, buttons)` adds buttons
  for the selected object ([guide](./details-buttons.md)).
- **Edits** — `studio.transaction(({set}) => set(obj.props.x, 10))` (undoable);
  `studio.scrub()` for drags.

Study **`@unseenco/backstage/threejs/extension`**
(`packages/threejs/src/extension`) for a full example: viewport helpers, object
registry with `autoAddObject`, and orbit-mode selection sync.

## API

[Studio API](/api/backstage-studio): `IExtension`, `IStudio`, `ToolConfig`,
`PaneClassDefinition`, `PaneContext`, `IPane` and `IStudioPanes`.

Legacy step-by-step tutorials with screenshots lived on the old website; port
more examples here as the extension API stabilizes.
