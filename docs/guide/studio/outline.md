---
title: Outline and selection
order: 2
---

# Outline and selection

The outline lists everything Studio can edit. Click something there and
[Details](./editing-props.md#details) shows its values.

<Shot name="outline" alt="The outline with a project, its sheets, the default variant, folders and objects, one of them selected" />

## What's in it

| Row     | Is                                                                                           |
| ------- | -------------------------------------------------------------------------------------------- |
| Project | the whole document. Selecting it lets you [export it](../ship/saving.md#export)              |
| Sheet   | a section or component with its own timeline. Selecting it shows its settings, if it has any |
| Variant | an alternative [layout and timeline](./variants.md). Every sheet has `default`               |
| Folder  | a group of objects                                                                           |
| Object  | one thing on the page with values you can edit                                               |

A sheet used several times on a page, one per card for example, appears once.
Editing it changes every copy
([Sheet instances](../build/sheets.md#sheet-instances)).

Rows can carry small marks:

- a dot: changed from the saved state file (projects, sheets and objects);
- a label: the object's type, such as `Mesh`;
- a link icon: the object [shares values](../build/shared-objects.md) with other
  sheets;
- a dot on an object under a variant: the variant overrides it.

Objects and folders sort by name, with numbers in order (`Box 2` before
`Box 10`). A developer can
[pin some to the top](../build/lifecycle.md#outline-order) and create the
folders.

## Open and close

Click a folder row to open or close it, and the arrow beside a project, sheet or
variant for those. `Shift` + click does the same to everything inside.

## Filter

Type in **Filter objects**, or press `/` with the pointer over the outline. The
letters only need to appear in order, so `hdbtn` finds `Header / Button`. Type
labels such as `Mesh` match too, and a sheet whose name matches shows all its
objects. `Escape` clears the filter.

## Object menu

Right-click an object. An item only appears where it can do something.

| Item                                                        | Does                                                                               |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Reset all to saved**                                      | go back to the values in the state file                                            |
| **Reset all to default**                                    | remove your values and keyframes, in the active variant                            |
| **Copy all values**                                         | [copy its values to other objects](./editing-props.md#copy-values-between-objects) |
| **Open in state file**                                      | jump to it in your code editor (with the dev server)                               |
| **Override in variant: …** / **Remove override**            | manage [variants](./variants.md)                                                   |
| **Add to sequence at playhead** / **Remove from sequence**  | [GSAP](../integrations/gsap.md) and [Anime.js](../integrations/animejs.md) only    |
| **Add animation from…**                                     | play another object's keyframes on it ([Animation clips](./animation-clips.md))    |
| **Duplicate** / **Delete**                                  | objects [added in Studio](./adding-objects.md) only                                |
| **Use shared values** / **Use these values on every sheet** | [shared objects](../build/shared-objects.md) only                                  |

Right-click a sheet for **Add sheet to sequence…**, which plays
[another sheet](./animation-clips.md#whole-sheets) on its timeline.

A sheet where you can [add objects](./adding-objects.md) has a plus beside it.
Right-click a project for **Open state file** (with the dev server).

## Select several objects

- `Ctrl`/`Cmd` + click adds an object to the selection, or takes it out.
- `Shift` + click selects every object between the last one you clicked and this
  one.
- `Ctrl`/`Cmd` + click a folder to select the objects in it.

The objects can be on different sheets of one project. Details then shows
[all of them](./editing-props.md#several-objects). Right-click any selected
object for what works on them all: the resets, **Paste all values** (after a
copy), variant overrides, and **Duplicate** and **Delete** if they were all
added in Studio. Right-clicking an object outside the selection selects just
that one.
