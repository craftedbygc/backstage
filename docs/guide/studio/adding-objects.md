---
title: Adding objects
order: 9
---

# Adding objects

Add more of something the project allows, such as another light, sticker or
point for the camera to look at. A developer decides what can be added, with
[object factories](../build/object-factories.md).

## In Studio

A sheet where you can add objects has a plus beside it in the
[outline](./outline.md).

<Shot name="add-object" alt="The New object menu open beside a sheet in the outline, listing what can be added" />

1. Click the plus, or right-click the sheet, and pick what to add.
2. Type a name, or keep the one filled in, and press **Create**.

The object appears selected, in a folder named after its kind. Right-click that
folder to add another. A `/` in the name makes a folder inside it.

<DemoLink name="objects-made-in-studio">
  Dress a set with your own shapes, lights and points.
</DemoLink>

## Duplicate and delete

Right-click an object you added:

- **Duplicate** makes a copy with the same values and keyframes, under the next
  free name (`Light 2`).
- **Delete** removes the object with its values and keyframes.

With [several of them selected](./outline.md#select-several-objects), the items
act on all of them. Each is one undo step. Objects that the page's code creates
don't have these items, because Studio can't change the code.

A name can't be changed later, because values and keyframes are saved under it.
To rename an object, delete it and make a new one. A new object starts from the
values in the code.

An object greyed out in the outline is one that was saved but can't be made on
this page. Its label says why. Its values are kept unless you right-click it and
choose **Delete**.

## With shared objects

Some kinds of object [share their values](../build/shared-objects.md). The
developer chooses how:

- **All of one kind share.** Every one shows the same values, a duplicate too.
- **Each has its own.** A duplicate starts with the same values and is then on
  its own.

Deleting an object keeps its shared values, as other sheets may use them.
