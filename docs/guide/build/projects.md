---
title: Projects
order: 1
---

# Projects

A **project** holds everything Backstage animates for your page: its
[sheets](./sheets.md), their [objects](./objects.md), and the state file with
the values and keyframes people edit in Studio. Most pages need one.

## Creating a project

```ts
import { getProject } from '@unseenco/backstage'
import state from './state.json'

export const project = getProject('My Project', { state })
```

The name is the project's id: 3 to 32 characters, with no space at the start or
end. It names the project in Studio and in the browser's storage.

Call `getProject` in one module and import the project from there. A second call
with the same name returns the same instance, but only if the config is equal
(compared deeply). A different one **throws** outside production, and that
includes leaving the config out the second time. In production builds the second
config is ignored.

## State

Project **state** is a JSON snapshot of sheets, objects, keyframes and values.
While you work, Studio keeps your edits in the browser's `localStorage`. To ship
them, write them to a file with **Publish** or **Export … to JSON**
([Saving and shipping](../ship/saving.md)) and pass it as `state`.

- **Before there is a file**, leave `state` out. This only works with Studio
  loaded: without it, a project with no state throws in the browser after a
  second, and logs an error on a production server.
- **A file Backstage can't read** (its `definitionVersion` is missing or wrong)
  throws.
- **Studio and the file can differ.** Studio shows the difference as unsaved
  changes. Production reads only the file.

[Backstage Lite](../lite/setup.md) uses the same file for static values.

## Options

The second argument of `getProject`, all optional:

| Option            | What it does                                                                                                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state`           | The state file to load.                                                                                                                                                                 |
| `assets.baseUrl`  | Where your [image and file assets](./assets.md) are served from.                                                                                                                        |
| `numberPrecision` | Decimal places for number props in Studio, a whole number of 0 or more. Without it, Studio's own [setting](../studio/settings-and-layout.md#project-settings) applies (**3** at first). |

A prop's own `precision` wins over `numberPrecision`: see
[Number precision](./prop-types.md#number-precision).

## Ready

With Studio loaded, a project takes a moment to load its state and assets. Wait
for it before you play a sequence or ask for an asset's URL:

```ts
project.ready.then(() => {
  project.sheet('Scene').sequence.play()
})
```

Without Studio it resolves on the next tick. `project.isReady` is the same thing
as a boolean you can check synchronously; it is never `true` right after
`getProject`.

## Project members

| Member                             | What it is                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| `sheet(id, instanceId?, options?)` | Gets or creates a [sheet](./sheets.md).                                           |
| `ready`, `isReady`                 | [Whether it has loaded](#ready).                                                  |
| `address`                          | `{ projectId }`.                                                                  |
| `getSheets()`                      | The sheets loaded now ([Lifecycle](./lifecycle.md)).                              |
| `unloadSheet(id, instanceId?)`     | Removes one instance from memory, or every instance of that id. Keeps the values. |
| `unloadSheets()`                   | Removes every loaded sheet.                                                       |
| `getAssetUrl(asset)`               | The URL of an [image or file](./assets.md) value.                                 |
| `type`                             | `'Backstage_Project_PublicAPI'`.                                                  |

## API

[`getProject`](/api/backstage-core), [Project API](/api/backstage-core.iproject)
