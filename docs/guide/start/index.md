---
title: What is Backstage?
order: 1
---

# What is Backstage?

Backstage is a motion design library for the web with a visual editor. You say
in code what can move, then you, a designer or an AI agent make it move in
**Studio**, an editor that opens on top of your real page.

<Demo name="sequencing" panes="sequencer" />

That's the real editor, and the page it edits. Click in it, press `Space` to
pause, then drag a keyframe and play it again.

## How you work with it

1. **In code, declare objects and their props.** An object can be a heading, a
   Three.js mesh, a camera, a shader's uniforms or plain numbers.

   ```ts
   const title = sheet.object('Title', { y: 0, opacity: 1 })
   title.onValuesChange(({ y, opacity }) => {
     /* put them on the page */
   })
   ```

2. **In Studio, set and animate them.** Change values, add keyframes, shape the
   easing. Nobody has to touch the code again to change the timing.
3. **Ship the result.** Studio saves everything to a JSON file in your project.
   Your live page loads that file and a small runtime. Studio stays out of it.

## What it works with

| Your page uses             | Start with                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| HTML, CSS, SVG or canvas   | [Quick start](./quick-start.md)                                                                                       |
| Three.js                   | [Three.js](./three-js.md)                                                                                             |
| React Three Fiber          | [React Three Fiber](./react-three-fiber.md)                                                                           |
| No bundler                 | [A page without a bundler](./no-bundler.md)                                                                           |
| GSAP or Anime.js           | [GSAP](../integrations/gsap.md) or [Anime.js](../integrations/animejs.md): keep your tweens and retime them in Studio |
| No timeline, only settings | [Backstage Lite](../lite/index.md)                                                                                    |
| Sliders for its visitors   | [Visitor controls](../build/visitor-controls.md)                                                                      |

## Pick where to start

- **You write code:** the [Quick start](./quick-start.md) takes one page from
  install to shipped. Then read
  [How it fits together](./how-it-fits-together.md).
- **You design or edit:** take [the tour of Studio](../studio/index.md). You
  need no code.
- **You work with an AI agent:** [Start with an agent](./with-an-agent.md).

[All the demos](https://backstage.unseen.co/playground/) open with Studio on
them, so you can change anything you see.
