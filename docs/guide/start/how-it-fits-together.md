---
title: How it fits together
order: 3
---

# How it fits together

Five ideas explain most of Backstage. Studio's panes and the code API use the
same names for them.

```text
Project            saved in one file
└─ Sheet           a group that shares a timeline
   ├─ Sequence     the timeline: keyframes, easing, clips
   └─ Object       something that can change
      └─ Prop      one value: a number, a colour, an image…
```

## Projects

A **project** is what gets saved together. Most sites have one for each page or
scene. Its name ties the code to the saved file, so keep it the same.
[Projects](../build/projects.md)

## Sheets

A **sheet** holds objects that animate together, such as `Intro` or `Menu`.

```ts
const sheet = project.sheet('Intro')
```

Use the same sheet several times on a page by giving each one an **instance**
name. They share the animation and play on their own:

```ts
const submit = project.sheet('Button', 'submit')
const cancel = project.sheet('Button', 'cancel')
submit.sequence.play() // cancel stays where it is
```

A sheet can also have **variants**, for example one for phones, with other
values and other keyframes. [Sheets](../build/sheets.md) ·
[Variants](../build/variants.md)

## Objects and props

An **object** is anything with values: a heading, a mesh, a camera, a group of
settings. Its **props** have types, which decide the control Studio shows and
how the value moves between keyframes.

```ts
const title = sheet.object('Title', {
  y: types.number(0, { range: [-200, 200] }),
  color: types.rgba({ r: 1, g: 1, b: 1, a: 1 }),
})
```

Backstage never touches your page. It gives you values and you use them:

```ts
title.onValuesChange((values) => {
  heading.style.transform = `translateY(${values.y}px)`
})
```

For Three.js, [`autoAddObject()`](../integrations/three-js.md#autoaddobject)
declares the props and applies them for you. [Objects](../build/objects.md) ·
[Prop types](../build/prop-types.md)

## Sequences

Every prop starts **static**: one value, set in Studio. **Sequence** it and it
gets keyframes on the sheet's timeline instead. One object can have both.

Your code plays the timeline, or ties it to scroll:

```ts
sheet.sequence.play()
```

[The sequencer](../studio/sequencer.md) · [Playback](../build/playback.md) ·
[Scroll](../build/scroll.md)

## Where values live

A prop's value comes from the first of these that has one:

1. its keyframes, at the playhead;
2. the value set in Studio;
3. `initialValue`, if your code set one;
4. the default in your code.

What you set in Studio is saved in two places:

- **In your browser,** as you make each change. Reloading keeps it, and nobody
  else sees it.
- **In the state file,** when you press **Publish**. That's the JSON your page
  loads with `getProject('Home', { state })`, and the only thing your live site
  has.

[Saving and shipping](../ship/saving.md)

## What ships and what doesn't

| Part                                             | When it runs                                                                       |
| ------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `@unseenco/backstage` and the state file         | On your live site                                                                  |
| [Visitor controls](../build/visitor-controls.md) | On your live site, if you add them                                                 |
| `@unseenco/backstage/studio`                     | In development, or [when a reviewer asks for it](../ship/studio-on-a-live-site.md) |
| The [dev server](../ship/dev-server.md)          | On your computer                                                                   |

## Extensions

Studio can be added to: buttons in Details, panes, toolbar tools. The
[Three.js tools](../studio/viewport.md) are made that way, and
[yours can be too](../extend/panes.md).
