# Three.js with Backstage Lite

[`@unseenco/backstage/threejs`](/guide/extensions/threejs.md) works with both full Backstage and Lite.

## Alias core and Studio

The Three.js helpers import `@unseenco/backstage`, and the extension also imports `@unseenco/backstage/studio`. In a Lite app, point both at the Lite versions in your bundler. Without that, the full versions end up in your bundle next to Lite. In Vite:

```ts
// vite.config.ts
export default defineConfig({
  resolve: {
    alias: [
      {find: /^@unseenco\/backstage$/, replacement: '@unseenco/backstage/core-lite'},
      {find: /^@unseenco\/backstage\/studio$/, replacement: '@unseenco/backstage/studio-lite'},
    ],
  },
})
```

Match the whole name, as above, so that `@unseenco/backstage/threejs` and the other subpaths stay as they are.

Use **one** core and **one** Studio per app:

| Runtime | Studio (dev) |
| --- | --- |
| `@unseenco/backstage` | `@unseenco/backstage/studio` |
| `@unseenco/backstage/core-lite` | `@unseenco/backstage/studio-lite` |

Do not mix full core with studio-lite (or core-lite with full studio) in the same bundle.

## Studio extension

Import the extension from **`/extension`** so production does not pull Studio:

```ts
import studio from '@unseenco/backstage/studio-lite'
import {buildExtension} from '@unseenco/backstage/threejs/extension'

studio.initialize()
const devtools = buildExtension({
  renderer,
  studio,
  scenes: [{name: 'Main', scene, camera}],
})
studio.extend(devtools.extension)
```

Runtime in production:

```ts
import {autoAddObject} from '@unseenco/backstage/threejs'
import {getProject} from '@unseenco/backstage/core-lite'
```

See the [Three.js extension guide](/guide/extensions/threejs.md) for `configureBackstageThreejs`, shared materials, and orbit mode—the APIs are the same.

## Playground reference

Monorepo playground (`yarn playground`):

- **`/shared/lite-with-threejs/`** — core-lite + studio-lite + Three.js extension with bundled `state.json`.
- **`/shared/backstage-lite/`** — DOM-only lite demo (no Three.js).

### `?backstage-lite-peers` (playground only)

Lite Three.js demos in the playground import:

```ts
import {autoAddObject} from '@unseenco/backstage/threejs?backstage-lite-peers'
import {buildExtension} from '@unseenco/backstage/threejs/extension?backstage-lite-peers'
```

That query suffix is resolved by a **Vite plugin** in `packages/playground` so that Lite and full demos can share one dev server. **Do not use `?backstage-lite-peers` in your own app**: use the [aliases](#alias-core-and-studio) and the normal `@unseenco/backstage/threejs` paths.

## Related

- [Getting started](./getting-started.md)
- [Variants](./variants.md)
