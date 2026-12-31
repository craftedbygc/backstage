---
title: Editing props
order: 3
---

# Editing props

A prop is one value of an object: a position, a colour, a headline, an image.
Select an object in the [outline](./outline.md) and change its props in the
Details pane. The page updates as you go, and every edit can be undone.
Developers define props with [prop types](../build/prop-types.md).

## Details

<Shot name="details" alt="The Details pane showing an object's groups, with number sliders, a colour, choices and on/off switches" />

Select an object to edit its props, or a sheet to edit its sheet-wide props. A
selected project offers **Save … to project** (with the dev server) and **Export
… to JSON**.

- **Filter:** **Filter properties**, or `/`, narrows the list. A matching group
  shows everything in it.
- **Groups:** click a title to open or close it. `Shift` + click does every
  group inside too.
- **⋯ menu:** actions on the whole object, the same as right-clicking the pane's
  header.

Try the controls here:

<Demo name="prop-types" panes="details" select="Table::Cards / Orb" />

## Controls

| Prop                | How to edit                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Number with a range | a slider: click or drag along it. Click the number itself to type                                                                |
| Other number        | drag sideways to change it, `Alt`/`Option` for finer steps, or click and type                                                    |
| `x` `y` `z`         | three fields on one row. Open the group to give each its own row                                                                 |
| Colour              | type `#rrggbb` (`#rrggbbaa` with opacity), or click the swatch for the picker                                                    |
| Gradient            | click the bar to open it ([Gradients](#gradients))                                                                               |
| On / off            | click the toggle or the row                                                                                                      |
| Choice              | click one of the buttons, or pick from the menu                                                                                  |
| Text                | click and type. The page updates as you type                                                                                     |
| Image               | click **Upload image**, or drop a file on it (images and `.hdr`). Click or drop again to replace it. The bin is **Delete image** |
| File                | the same with **Upload file** and **Delete file**, for any file                                                                  |
| Path                | click the summary to open the **Path** settings ([Camera paths](./camera-paths.md))                                              |

A project can have [controls of its own](../extend/custom-props.md) too, such as
a focal point on a photo or a menu of brand colours. They animate, undo and
reset like the rest.

In a typed field, `Enter` keeps the value and `Escape` puts the old one back.

::: info

Uploaded images and files are kept in your browser. **Publish** doesn't write
them into the project: a developer gets them with
[**Export … to JSON**](../ship/saving.md#export), which downloads them as a zip.

:::

## Gradients

<Shot name="gradient" alt="The gradient editor, open from a prop in the Details pane: a bar with a handle for each colour, the place of the selected one, and the colour picker" />

- **Add a colour:** click the bar where you want it, or press **+**.
- **Move it:** drag its handle, past the others if you like, or type its
  **Position**. The arrow keys move it by 1%, or 10% with `Shift`.
- **Change it:** select its handle and use the picker below. The colours can be
  see-through.
- **Remove it:** press `Delete` or **−**. A gradient keeps at least two colours.

`Tab` goes from one handle to the next. A drag is one step to undo.

## Prop marks

The mark to the left of each prop says how it's driven:

| Mark      | Means                                                |
| --------- | ---------------------------------------------------- |
| faint dot | not animated, not changed                            |
| yellow    | changed from the saved state file                    |
| ring      | set by the page's code as it runs, never saved       |
| diamond   | sequenced; filled when the playhead is on a keyframe |

Hover the mark of a prop that can be animated and click the diamond to
**sequence** it, which puts it on the [sequencer](./sequencer.md)'s timeline. On
a sequenced prop, click the mark to add or remove a keyframe at the playhead,
and use the arrows that appear around it to jump to the previous or next one.
Changing a sequenced value also sets a keyframe at the playhead.

A prop driven by an [animation clip](./animation-clips.md) can't be edited here.
Its tooltip names the clip.

## Prop menu

Right-click a prop. Right-click a group for the versions in brackets, which act
on everything in it. Items only appear where they apply.

| Item                                                      | Does                                                           |
| --------------------------------------------------------- | -------------------------------------------------------------- |
| **Sequence** (**Sequence all**)                           | animate it                                                     |
| **Make static** (**Make all static**)                     | delete its keyframes and keep the value shown at the playhead  |
| **Reset to default** (**Reset all to default**)           | remove your value, going back to the one the page's code gives |
| **Revert to saved value** (**Revert all to saved value**) | go back to what the state file says                            |
| **Open source**                                           | on a prop driven by a clip, go to the object it comes from     |

Props of [shared objects](../build/shared-objects.md#in-studio) also have
**Override on this sheet**, **Use shared value** and **Use this value on every
sheet**.

## Several objects

With [several objects selected](./outline.md#select-several-objects), Details
has a section for each, and one on top called **Shared props**: the props they
all have, with the same name and type. An edit there changes every object, in
one undo step.

- A prop whose values differ shows **Mixed**. Drag a number to move each value
  by the same amount, or type to set them all.
- As with one object, the edit is a keyframe where the prop is sequenced.
- The mark and the right-click menu work on all of them too.
- An object whose prop is driven by a clip is left out. The prop's tooltip says
  which.

The first three sections start open. `Shift` + click a section's title to open
or close them all. Details lists up to 20 objects, but **Shared props** always
edits the whole selection.

**Shared props** has nothing to do with
[shared objects](../build/shared-objects.md), which keep the same values on
several sheets.

## Copy values between objects

1. Right-click the source object and choose **Copy all values** (also in the
   **⋯** menu).
2. Object icons in the outline turn into checkboxes. Tick the objects to paste
   to.
3. Right-click any object and choose **Paste all values to N checked**, or
   **Paste all values** to paste onto the object you clicked.

Props are matched by name and group. Props the target doesn't have, or has
sequenced, are skipped, and the notification counts them. The paste is one undo
step. `Escape` or **Cancel copy** ends copying.
