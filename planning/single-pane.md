# Single pane mode

One pane instead of Outline and Details, for a simpler Studio in the style of
lil-gui and DialKit, and the same pane alone for a site's visitors. Built for
Lite; full Studio takes the same options.

## Options

```ts
studio.initialize({
  layout: 'single-pane', // 'panes' (default) | 'single-pane' | 'details-only'
  paneAnchor: 'bottom-left', // or {right: 40, top: 120}
})
```

- `layout` is one option because its values exclude each other.
  - `'single-pane'`: for the people who build the site. The toolbar stays
    (publish, versions, settings), without **Outline** and the docking button.
  - `'details-only'`: for the people who visit it. Only the pane.
- `paneAnchor` is where the pane starts: a corner, or a distance in pixels from
  two sides. Dragging it moves it anywhere, and wins from then on. Default:
  `'top-right'`.

Neither is a setting in the Settings pane: which people see which Studio is the
site's decision, not theirs.

## The pane

- Projects, sheets and folders (from `/` in object keys) nest as folders. A
  project or sheet that is the only one gets no folder. An object is a folder
  with its own props in it. When there's also a folder with its name (`Card` and
  `Card / Chip`), they are one.
- No **Shared props**: every value belongs to one object. Props that an object
  shows from another (`showPropsOf`) are left out if that one is in the list.
- A sheet with variants has a switch for them. The pane edits the variant that
  shows, as Details does.
- Folders start open, objects closed, unless there are three or fewer. What was
  opened is remembered with the outline's folders.
- Opening an object selects it, so extensions can put their handles on it.
  Selecting one elsewhere (in a 3D scene, by an agent) opens it.
- It keeps its distance to the two window sides it is nearest, and snaps to
  them. At the bottom it grows upwards. It is as tall as its content, only its
  width can be changed, and it can be collapsed to its title.
- It always floats, and doesn't merge with other panes.

## For visitors (`details-only`)

- The Lite interface, whatever package it's in: a visitor can't make keyframes.
- No right-click items or tooltips about code, no marks beside the props. What's
  left in the menu is putting a value back.
- No dev server, agents, versions, update check or extension panes. Of the
  shortcuts, undo and redo work while the focus is in the pane, and `Alt` + `\`
  hides it.
- Changes stay in the visitor's browser. When a new state is deployed, that one
  is used and their changes go, without the dialog that asks a developer.
- **Reset** puts everything back to the saved state.

## Where the code is

`studio/src/utils/studioLayout.ts` holds the options. The pane is in
`studio/src/panels/SinglePane/`: `anchorPane.ts` (snapping and which sides it
keeps to), `SinglePane.tsx` (the card), `ObjectFolders.tsx` (the list). The tree
of folders is the outline's (`OutlinePanel/objectTree.ts`).
