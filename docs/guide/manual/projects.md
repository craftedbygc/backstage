# Projects

All Backstage work lives in a **project**. One page often uses a single project; you can create several with different names.

## Creating a project

```ts
import {getProject} from '@unseenco/backstage'

const project = getProject('My Project')
```

`getProject` is idempotent: the same name returns the same instance.

## State

Project **state** is the JSON snapshot of sheets, objects, keyframes, and overrides. With Studio open, edits are stored in the browser (typically `localStorage`). For shipping, write it to a JSON file ([Saving and shipping state](./saving-state.md)) and load it in code.

> **Backstage Lite:** The same export/import flow works for static-only projects—load `{ state }` in `@unseenco/backstage/core-lite` and omit Studio from production. See [Backstage Lite — Getting started](../backstage-lite/getting-started.md).

```ts
import projectState from './state.json'

const project = getProject('My Project', {state: projectState})
```

Optional project config:

```ts
const project = getProject('My Project', {
  state: projectState,
  numberPrecision: 2, // Studio number formatting (default 3)
})
```

See [Prop types — number precision](./prop-types.md#number-precision).

### Unsaved changes

When in-memory state diverges from the JSON you passed to `getProject({ state })`, the toolbar shows **N unsaved changes** (the number of changed props) and the outline marks each changed sheet and object with a dot. Click the count to [see and revert every change](./studio.md#unsaved-changes).

Without `state` there's nothing to compare against, so no count or dots show. [Publish](./dev-server.md#_3-publish) still writes the project's first state file.

Write the changes with **Publish** (with the [dev server](./dev-server.md)) or export the file again before deploying, so production matches what you authored. The whole flow: [Saving and shipping state](./saving-state.md).

### Assets base URL

If you use image props, configure where exported assets live:

```ts
const project = getProject('My Project', {
  state: projectState,
  assets: {baseUrl: '/backstage-assets'},
})
```

See [Assets](./assets.md).

## Ready

Studio loads projects asynchronously. Wait before playing:

```ts
project.ready.then(() => {
  console.log('Project loaded')
})
```

Use [`Project.isReady`](/api/backstage-core) for a synchronous check.

## API

[Project API](/api/backstage-core.iproject)
