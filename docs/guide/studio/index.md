---
title: A tour of Studio
order: 1
---

# A tour of Studio

Studio is the visual editor that opens over your page. Pick something, change it
or animate it while the page runs, and publish the result. A developer sets it
up once ([Quick start](../start/quick-start.md)); nothing here needs code.

## Take the tour

The first time you open Studio, it offers a short tour that points at each of
its main parts. Press **Start tour**, or **Not now** and it won't ask again.

<Shot name="guided-tour" alt="The tour's card beside the Details pane, which has a ring around it" />

You can keep using Studio while it's open, and it changes nothing in your
project. Press **Skip** or `Esc` to leave it at any step. The arrow keys go
forward and back while the card has keyboard focus.

To see it again, open **Settings** and press **Start tour**, or add
`?backstage-tour` to the page's address. That address also works as a link for
someone new to the project.

## Layout

<Shot name="tour" alt="Studio around a page, with numbered badges on the toolbar, outline, page, details pane and sequencer" />

1. **Toolbar**: shows and hides the panes, saves, publishes and opens settings.
2. **Outline**: everything you can edit, grouped by project, sheet and folder.
   See [Outline and selection](./outline.md).
3. **Your page**: still running. Studio shrinks it into the space between the
   panes, so nothing covers it.
4. **Details**: the props (the values) of what you selected. See
   [Editing props](./editing-props.md).
5. **Sequencer**: the timeline, where values change over time or with scroll.
   See [Sequencer](./sequencer.md).

Some projects add more panes, shown in a column beside Details.

<DemoLink name="sequencing">
  The page in the picture, with Studio open on it.
</DemoLink>

## Toolbar

Hover a button to see its name and shortcut.

| Where  | Button                             | Does                                                                                                                              |
| ------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Left   | **Outline**, **Sequencer**         | show or hide those panes                                                                                                          |
| Left   | **Float panels** / **Dock panels** | switch between [docked and floating](#docked-and-floating)                                                                        |
| Left   | **Open in remote mode**            | move Studio to a [second window](./settings-and-layout.md#remote-editor-window)                                                   |
| Left   | **Page size**                      | show the page at a [phone's or tablet's size](./page-sizes.md#phone-and-tablet-preview)                                           |
| Left   | project tools                      | added by the project, such as the [3D viewport](./viewport.md) controls                                                           |
| Centre | project, sheet and variant         | says what the sequencer is showing                                                                                                |
| Right  | **N unsaved changes**              | list what differs from the saved file, and [revert it](../ship/saving.md#unsaved-changes). Only there when something differs      |
| Right  | **Reset state**                    | **Reset project state…** removes your browser's copy of the project; **Reset studio state…** puts the layout back. Both ask first |
| Right  | **Publish**                        | [save your changes into the project](../ship/saving.md#publish). Only on your own computer or with the dev server connected       |
| Right  | agent button                       | see [below](#the-agent-button)                                                                                                    |
| Right  | **Notifications**                  | open the [notification list](#notifications)                                                                                      |
| Right  | chevron                            | hide or show the right-hand pane                                                                                                  |
| Right  | **Settings**                       | open [Settings](./settings-and-layout.md#settings)                                                                                |
| Right  | **Hide Studio**                    | hide all of Studio; `Alt`/`Option` + `\` brings it back                                                                           |

In a narrow window the toolbar drops button labels until it fits.

### The agent button

An AI agent such as Claude can read the open tab and preview edits. Its edits
change nothing until you apply them.

| You see                | It means                                                                                                                         | Click it to                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| the agent icon         | an agent has used this tab. Its tooltip says **connected**, **reconnecting** or **disconnected**                                 | **Disconnect** it, or **Reconnect**              |
| **Agent disconnected** | agents reach this tab through your [dev server](../agents/edit-on-your-machine.md#connect-claude-code), and it stopped answering | **Check again** after restarting it, or **Hide** |

## Docked and floating

Studio opens **docked**: the outline on the left, Details on the right and the
sequencer at the bottom. **Float panels** turns the panes into cards you can
drag over a full-size page. See
[Settings and layout](./settings-and-layout.md#docked-and-floating).

## Your first edit

1. Click an object in the outline.
2. In Details, drag a number or pick a colour. The page changes straight away,
   and the toolbar shows **1 unsaved change**.
3. Press `Ctrl`/`Cmd` + `Z` to undo it, and `Ctrl`/`Cmd` + `Shift` + `Z` to
   redo.
4. To animate the value, click the small mark beside the prop. Move the playhead
   in the sequencer and change the value again.
5. Press **Publish** and confirm.

Your edits are kept in your browser as you make them, so a reload doesn't lose
them. Other people only see them once they're published.

## Notifications

Studio reports results and problems (publishing, pasting, merges, storage errors
and errors on the page) as notifications. With the list closed they pop up
briefly and the bell gets a dot. Click the bell to read them all. They stay
until you dismiss or **Clear** them, and some have a button, such as **Reload
from disk**.

## Where to go next

- [Editing props](./editing-props.md): every control.
- [Sequencer](./sequencer.md), [Easing](./easing.md) and
  [Graph editor](./graph-editor.md): animation.
- [Variants](./variants.md) and [Phone and tablet preview](./page-sizes.md):
  other layouts and screen sizes.
- [3D viewport](./viewport.md): for Three.js scenes.
- [Keyboard and mouse](./shortcuts.md).
