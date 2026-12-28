---
title: Variants
order: 10
---

# Variants

A variant is a second version of a sheet for another situation, such as
`mobile`. The same objects can have other values and other animation there.
Every variant starts from `default` and only stores what you change.

A developer [adds or removes variants](../build/variants.md) and chooses when
the page uses each one. In Studio you switch between them and decide which
objects differ.

<Demo name="sheet-variants" panes="outline" />

## Switching

Each sheet lists its variants in the [outline](./outline.md). Click one to show
it on the page. Its row says **active**, and the middle of the toolbar names it
beside the sheet. In the [phone and tablet preview](./page-sizes.md), Studio
also follows the variant the page picks for that size.

## Overriding an object

An object shows its `default` values and keyframes until you override it. To
override one, right-click it in the outline under `default` and choose
**Override in variant: …**. It starts with a copy of the `default` keyframes,
and values you haven't changed keep following `default`.

The variant then lists the objects overridden in it, each with a dot whose
tooltip says **Overridden in** and the variant. **Remove override**, in the
object's menu there, deletes its values and keyframes in that variant, so it
follows `default` again. Both work on
[several selected objects](./outline.md#select-several-objects).

## Where your edits go

It depends on the object, not only on the active variant:

| In the active variant, the object is | Your edits go to                                                          |
| ------------------------------------ | ------------------------------------------------------------------------- |
| overridden                           | that variant                                                              |
| not overridden                       | `default`, so they show in every variant that doesn't override the object |

This covers values, keyframes, **Sequence**, **Make static** and the reset
items. You can select an object that isn't overridden by clicking it on the
page, where the project allows that.

Two things override the object in the active variant first: adding an
[animation clip](./animation-clips.md), and
[an agent's edits](../agents/what-agents-can-do.md).

Sheet-wide props are the same in every variant.
