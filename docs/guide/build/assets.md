---
title: Assets
order: 12
---

# Assets

An **asset** is an image or file that people pick in Studio. The prop holds a
reference to it, and `project.getAssetUrl()` turns that into a URL.

## Image and file props

```ts
import { getProject, types } from '@unseenco/backstage'
import state from './state.json'

const project = getProject('My Project', {
  state,
  assets: { baseUrl: '/backstage-assets' },
})

const card = project.sheet('Scene').object('Card', {
  texture: types.image('', { label: 'Texture' }),
  model: types.file('', { label: 'Model' }),
})
```

The value is `{ type: 'image', id }` or `{ type: 'file', id }`, where the id is
the file's name. An image prop takes images (and `.hdr`); a file prop takes
anything, unless it has an `accept` list. See
[Images and files](./prop-types.md#images-and-files) for their options.

## Base URL

`assets.baseUrl` is the folder your exported assets are served from: each URL is
built from it. Without it, that is the site root, as with `''`.

## Runtime

```ts
project.ready.then(() => {
  card.onValuesChange(({ texture }) => {
    const url = project.getAssetUrl(texture)
    if (url) img.src = url
  })
})
```

`getAssetUrl()` returns `undefined` when nothing is picked, and logs an error if
you call it before [`project.ready`](./projects.md#ready).

A default can also be a URL or a path (anything with a `/`, or `data:` and
`blob:`), which is returned as it is:

```ts
types.image('/textures/paper.png')
```

## From Studio to production

1. People upload in the Details pane, or drop a file on the prop. Studio keeps
   it in the browser (IndexedDB) under its file name. A different file with a
   name that is already used asks you to rename it.
2. Select the project and choose **Export … to JSON**. Besides the state file
   you get a `<project>.assets.zip` with every asset the project uses
   ([Saving and shipping](../ship/saving.md)).
3. Unzip it into the folder that `baseUrl` points to.

With `baseUrl` set, once a file is served there Studio drops its browser copy
and uses that one. Without it Studio keeps the copy, since a file of the same
name at the site root may be another one: set `baseUrl: ''` if your assets are
there. Studio also drops copies nothing refers to, the next time the page loads.

With [`persist: false`](./prop-types.md#images-and-files) a picked image lasts
until the page reloads. The Three.js extension's texture props are like that
([Materials](../integrations/three-js-materials.md)).

## API

[`types.image`](/api/backstage-core), [`types.file`](/api/backstage-core),
[`getAssetUrl`](/api/backstage-core.iproject)
