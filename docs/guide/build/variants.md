---
title: Variants in code
order: 8
---

# Variants in code

**Variants** give the same objects other values and keyframes, for a phone
layout for example, without a second sheet. Your code declares them and picks
one; people edit them in Studio ([Variants](../studio/variants.md)).

<DemoLink name="sheet-variants">
  One page with a layout and a timeline each for desktop and mobile. Pick <strong>mobile</strong> in the outline.
</DemoLink>

## Declaring variants

Call `sheet.declareSequenceVariants()` once, before you switch:

```ts
import { getProject } from '@unseenco/backstage'
import state from './state.json'

const sheet = getProject('My Project', { state }).sheet('Hero')

sheet.declareSequenceVariants(['default', 'mobile'])
```

The list **must include `default`**, or the call throws. It also throws for
duplicates, and for a name shorter than 3 characters.

The list isn't saved in the state file: it comes from your code, so keep the
same names as the ones you edited with. All instances of a sheet share it.

## Switching at runtime

```ts
const query = window.matchMedia('(max-width: 700px)')
const pick = () =>
  sheet.setActiveSequenceVariant(query.matches ? 'mobile' : 'default')

query.addEventListener('change', pick)
pick()
```

A name you haven't declared throws. `sheet.getActiveSequenceVariant()` returns
the one your code picked. Each [instance](./sheets.md#sheet-instances) has its
own.

`sheet.sequence` is the active variant's timeline, with its own playhead and
length, so read it after switching:

```ts
sheet.setActiveSequenceVariant('mobile')
sheet.sequence.play()
```

While Studio is open, once a variant has been picked there, the page shows that
one and not your code's pick. The
[phone and tablet preview](../studio/page-sizes.md#phone-and-tablet-preview)
goes the other way: Studio follows the variant your code picks in it.

## What a variant inherits

An object follows `default` until someone overrides it in the variant in Studio
([Overriding an object](../studio/variants.md#overriding-an-object)). An
overridden object keeps its own values and keyframes over `default`'s, prop by
prop. [Sheet-level props](./sheets.md#sheet-level-props) are the same in every
variant.

## Values callbacks

`onValuesChange` says which variant the values are from:

```ts
const card = sheet.object('Card', { x: 0 })

card.onValuesChange((values, { variant }) => {
  console.log(variant, values.x)
})
```

## In Backstage Lite

The same three calls work in [Lite](../lite/index.md). There a variant is a set
of static values: there are no keyframes, length or playhead, and
`sheet.sequence.play()` does nothing. Keyframes in a state file from full
Backstage are ignored.

## API

[`declareSequenceVariants`](/api/backstage-core),
[`setActiveSequenceVariant`](/api/backstage-core),
[`getActiveSequenceVariant`](/api/backstage-core)
