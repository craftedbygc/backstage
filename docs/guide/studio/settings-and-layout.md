---
title: Settings and layout
order: 13
---

# Settings and layout

Arrange Studio around your page, and set how it behaves for you or for everyone
on the project.

## Docked and floating

Studio opens **docked**: outline on the left, Details on the right, sequencer at
the bottom, and your page shrunk into the space between them. Drag the gaps
between panes to resize them.

**Float panels** in the toolbar switches to **floating** mode, where the panes
are cards over your full-size page:

- drag a pane by its title bar. It may go partly off-screen, but its bar stays
  reachable;
- resize from any edge or corner;
- press a pane to bring it to the front;
- close it with the **×** in its bar;
- [merge panes](#merge-floating-panes) into one with tabs.

**Dock panels** switches back. Studio remembers your choice and the layout in
this browser. **Reset state** → **Reset studio state…** puts the layout back.

### Merge floating panes

Drag a pane onto another's title bar. The bar says **Merge with** and that
pane's name: let go, and they share one card, with a tab each. **Combine all
panes** in a pane's bar does it for every open pane at once.

<Shot name="merged-panes" alt="Outline, Details and two panes of the project merged into one floating pane with tabs" />

Tabs work as in the [docked column](#panes), and you can drag them:

- along the bar, to put them in another order;
- off the bar, to take a pane out. An outline shows where it will float. Let go
  on another pane's title bar to merge it with that one instead.

**Pane options** (**⋯**) in the bar takes panes apart too:

- **Float this pane** takes out the open tab;
- **Split all panes** puts each one back where it was.

The toolbar's buttons and shortcuts still show and hide each pane. For one
that's behind another tab, they bring its tab to the front. The sequencer needs
more room, so the card is wider while its tab is open.

## Panes

Show and hide the outline, sequencer and Details with the toolbar or
`Alt`/`Option` + `1` to `3`. A pane you close comes back from the same button.

A project can add panes of its own, and so can the
[3D tools](./viewport.md#camera-view). Each has a toolbar button. Docked, they
share a column beside Details, as tabs when there are several:

- close a tab with its **×**, or with `Delete` while the tab has keyboard focus.
  A single pane has **Close pane**;
- **Float this pane** lets one float over the page, and **Dock beside Details**
  puts it back;
- tabs that don't fit are in a **+N** menu.

## Settings

**Settings** in the toolbar opens in place of Details; **Close settings** brings
it back. Changes apply at once, and a setting you've changed gets a button that
puts its default back.

<Shot name="settings" alt="The Settings pane on its You tab, with appearance and editing options" />

### Your settings

The **You** tab is only for you. These are saved in your browser, for the
address you're on, so they also work on a staging site. They aren't undo steps,
and **Reset state** leaves them alone.

<!-- sync:settings-user -->

| Setting                       | Choices                          | Default      | What it does                                                                               |
| ----------------------------- | -------------------------------- | ------------ | ------------------------------------------------------------------------------------------ |
| **Colour mode**               | System, Light, Dark              | System       | System follows your computer’s light or dark mode.                                         |
| **UI scale**                  | 80%, 90%, 100%, 110%, 125%, 150% | 100%         | The size of everything in Studio. Your page is unchanged.                                  |
| **Motion**                    | System, Reduced                  | System       | Reduced keeps Studio’s menus and panels from moving.                                       |
| **Tooltips**                  | On, off                          | On           | Names and shortcuts when you hover a control.                                              |
| **Number drag speed**         | 0.5×, 1×, 2×                     | 1×           | How fast a value changes when you drag it. Alt is always finer.                            |
| **Sequencer scroll wheel**    | Scroll, Zoom                     | Scroll       | Ctrl + wheel does the other one.                                                           |
| **Confirm before publishing** | On, off                          | On           | Ask before Publish overwrites the state file.                                              |
| **Preview sizes**             | Names and sizes                  | Studio’s own | What Page size in the toolbar offers you. Dragging a preview’s edge changes its size here. |
| **New version notices**       | On, off                          | On           | Asks npm once a day for a newer Backstage.js.                                              |

<!-- /sync -->

Below them, **Start tour** opens the [tour of Studio](./index.md#take-the-tour).

#### Colour mode

Studio is light or dark to match your computer, and changes with it while it's
open. Pick **Light** or **Dark** to keep it that way. Your page isn't affected.
The setting is missing when the project has a [theme](../extend/themes.md) for
one mode only.

### Project settings

The **Project** tab is for everyone on the project. With the
[dev server](../ship/dev-server.md) running, changes are saved in
[`backstage.config.json`](../reference/config-file.md#project-settings), so you
can commit them:

<!-- sync:settings-project -->

| Setting                      | Choices         | Default      | What it does                                                  |
| ---------------------------- | --------------- | ------------ | ------------------------------------------------------------- |
| **Accent colour**            | A colour        | `#eaddcd`    | Studio’s buttons, selection and keyframes.                    |
| **Collapse outline folders** | On, off         | Off          | Folders you haven’t opened start collapsed.                   |
| **Number precision**         | 0 to 10         | 3            | Decimal places, unless a project or prop sets its own.        |
| **Preview sizes**            | Names and sizes | Studio’s own | What Page size in the toolbar offers everyone on the project. |

<!-- /sync -->

A value set in the project's [code](../reference/studio-options.md) wins, and
its row then says **Set in your code.** An accent colour from the project's
[theme](../extend/themes.md) says **Set by the theme.** Without a dev server,
and on deployed sites, these settings are read-only and come from the code.

The tab also shows which dev server Studio is connected to and the state file of
each project on the page.

## Remote editor window

**Open in remote mode** opens your page in a second window with Studio in it,
and hides Studio in the first, so you can edit on one screen and watch the clean
page on another. Selection, values, playhead, scroll and Studio state stay in
step between the two. Closing the second window brings Studio back in the first,
and next time it opens with the size and position you left it at.

If your page can't use the
[phone and tablet preview](./page-sizes.md#phone-and-tablet-preview), or you
need touch and pixel density too, open remote mode and turn on your browser's
device emulation in the first window (in Chrome, `F12`, then **Toggle device
toolbar**). Studio keeps its full size in the second window. If the page picks a
[variant](./variants.md) by size, pick the matching one in Studio too: once
you've picked a variant there, the page shows that one.
