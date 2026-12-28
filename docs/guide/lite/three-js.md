---
title: 'Three.js with Lite'
order: 3
---

# Three.js with Lite

[`@unseenco/backstage/threejs`](../integrations/three-js.md) works with both
full Backstage and [Lite](./index.md). The helpers and devtools are the same;
you point their imports at the Lite packages. Set up Lite itself first:
[Set up Lite](./setup.md).

<Demo name="lite-with-threejs" panes="outline" />

## Alias core and Studio

The Three.js helpers import `@unseenco/backstage`, and the extension also
imports `@unseenco/backstage/studio`. In a Lite app, point both at the Lite
versions in your bundler. Without that, the full versions end up in your bundle
next to Lite. In Vite:

```ts
// vite.config.ts
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@unseenco\/backstage$/,
        replacement: '@unseenco/backstage/core-lite',
      },
      {
        find: /^@unseenco\/backstage\/studio$/,
        replacement: '@unseenco/backstage/studio-lite',
      },
    ],
  },
})
```

Match the whole name, as above, so that `@unseenco/backstage/threejs` and the
other subpaths stay as they are.

Use **one** core and **one** Studio per app:

| Runtime                         | Studio (dev)                      |
| ------------------------------- | --------------------------------- |
| `@unseenco/backstage`           | `@unseenco/backstage/studio`      |
| `@unseenco/backstage/core-lite` | `@unseenco/backstage/studio-lite` |

Do not mix full core with studio-lite (or core-lite with full studio) in the
same bundle.

## Studio extension

Import the extension from **`/extension`** so production does not pull Studio:

```ts
import studio from '@unseenco/backstage/studio-lite'
import { buildExtension } from '@unseenco/backstage/threejs/extension'

studio.initialize()
const devtools = buildExtension({
  renderer,
  studio,
  scenes: [{ name: 'Main', scene, camera }],
})
studio.extend(devtools.extension)
```

Runtime in production:

```ts
import { autoAddObject } from '@unseenco/backstage/threejs'
import { getProject } from '@unseenco/backstage/core-lite'
```

`configureBackstageThreejs`, shared materials and orbit mode work as described
in the [Three.js pages](../integrations/three-js.md). Camera paths don't: Lite
can't play them.

## Related

- [Set up Lite](./setup.md)
- [Variants](../build/variants.md)
