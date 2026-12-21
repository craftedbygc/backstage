# Guides

Welcome to the Backstage documentation. These guides explain how to animate with Backstage in the browser. For type-level API detail, use the [API reference](/api/).

## Getting started

Backstage works with any front-end stack. Pick a tutorial that matches your project:

- [With THREE.js](./getting-started/with-three-js.md) — vanilla Three.js and a bundler
- [With HTML / SVG](./getting-started/with-html.md) — no bundler; CDN or script modules
- [With React Three Fiber](./getting-started/with-react-three-fiber.md) — notes for R3F (no official extension in this fork yet)

## Learn the model

- [Concepts](./concepts.md) — objects, props, sheets, sequences, extensions

## Manual

In-depth topics for day-to-day authoring:

- [Projects](./manual/projects.md)
- [Sheets](./manual/sheets.md) — including sheet-level props
- [Sheet objects](./manual/objects.md)
- [Prop types](./manual/prop-types.md)
- [Sequences](./manual/sequences.md)
- [Assets](./manual/assets.md)
- [Audio](./manual/audio.md)
- [Sheet sequence variants](./manual/sheet-variants.md) and [sequence modes](./manual/sheet-modes.md) (time or page scroll)
- [Studio UI](./manual/studio.md)
- [Saving and shipping state](./manual/saving-state.md) — from Studio edits to the JSON your app loads
- [Dev server](./manual/dev-server.md) — Publish writes state files into your project
- [Remote versions](./manual/remote-versions.md) — reviewers save versions on a deployed site, you merge them
- [Keyboard & mouse](./manual/keyboard-shortcuts.md)
- [Runtime lifecycle](./manual/runtime-lifecycle.md) — unload, detach, outline order
- [Authoring extensions](./manual/authoring-extensions.md)
- [Coding agents](./manual/coding-agents.md) — version-matched docs and skills for Claude Code, Codex, Cursor
- [Advanced](./manual/advanced.md)

## Backstage Lite

A smaller Backstage.js stack for apps that ship static prop values and sheet-level variants, without timelines, keyframes, or sequence playback in production.

- [Overview](./backstage-lite/index.md)

## Extensions

- [Overview](./extensions/index.md)
- [Three.js](./extensions/threejs.md) — `@unseenco/backstage/threejs`
- [GSAP](./extensions/gsap.md) — `@unseenco/backstage/gsap`

## Community

- [GitHub](https://github.com/craftedbygc/backstage) — source and issues

Moving between versions: [Upgrading](./upgrading.md). Release notes live in the repository [CHANGELOG](https://github.com/craftedbygc/backstage/blob/main/CHANGELOG.md).
