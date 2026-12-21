# Upgrading

How to move a project between Backstage versions. Full release notes are in the [CHANGELOG](https://github.com/craftedbygc/backstage/blob/main/CHANGELOG.md).

## From 0.7 to 0.8

```sh
npm i @unseenco/backstage@^0.8
```

Saved project state needs no changes. Studio now bundles its own React 19; your app keeps whatever React it uses (and `@unseenco/backstage/react` still uses yours).

### Renamed APIs

The experimental names are gone, with no aliases. Search your code for `__experimental` and rename:

| 0.7 | 0.8 |
| --- | --- |
| `studio.__experimental.__experimental_disblePlayPauseKeyboardShortcut()` | `studio.disablePlayPauseKeyboardShortcut()` |
| `studio.__experimental.__experimental_enablePlayPauseKeyboardShortcut()` | `studio.enablePlayPauseKeyboardShortcut()` |
| `studio.__experimental.__experimental_clearPersistentStorage()` | `studio.clearPersistentStorage()` |
| `studio.__experimental.__experimental_createContentOfSaveFileTyped()` | `studio.createContentOfSaveFileTyped()` |
| `studio.initialize({__experimental_rafDriver})` | `studio.initialize({rafDriver})` |
| `studio.extend(ext, {__experimental_reconfigure: true})` | `studio.extend(ext, {reconfigure: true})` |
| `studio.transaction(({__experimental_forgetObject, __experimental_forgetSheet}) => …)` | `studio.transaction(({forgetObject, forgetSheet}) => …)` |
| `sheet.sequence.__experimental_getKeyframes(pointer)` | `sheet.sequence.getKeyframes(pointer)` |
| `sheet.sequence.__experimental_getGsapClips()` | `sheet.sequence.getGsapClips()` |
| `sheet.sequence.__experimental_getGsapScrollTriggers()` | removed |

### Extensions

A toolbar `Flyout` item's `label` must be a string. Studio's React can't render an element made by your app's React; see [Authoring extensions](./manual/authoring-extensions.md#toolbar-items). Panes are unaffected: they mount into a DOM node you render into yourself.

### Remote editor links

The remote editor window now opens at `#backstage-editor`. Old `#editor` links still work.

### Things that changed without code changes

- **Studio looks different.** The UI was redesigned: panes float as cards and can be dragged, resized and docked; the toolbar shows an unsaved-changes count and a Publish button. See [Studio](./manual/studio.md) and the new [keyboard shortcuts](./manual/keyboard-shortcuts.md) (frame and keyframe stepping, pane toggles, `/` to filter).
- **Saved preferences carry over.** Studio moves Theatre.js `theatre-0.4` localStorage data to Backstage's keys on first load.
- **Cleanup on teardown.** `sheet.detachObject()` and `sheet.unload()` now also unregister GSAP animations and ScrollTriggers and stop Three.js auto-added objects syncing ([Runtime lifecycle](./manual/runtime-lifecycle.md)).
- **Outline order.** The outline sorts alphabetically. Use `outlineOrder` to pin objects to the top ([Runtime lifecycle — Outline order](./manual/runtime-lifecycle.md#outline-order)).

### New, opt in when you want them

- [Dev server](./manual/dev-server.md): Publish writes state files into your project (`npx backstage dev` or the Vite plugin).
- [Remote versions](./manual/remote-versions.md): reviewers save named versions from a deployed site; you merge them locally.
- [Coding agents](./manual/coding-agents.md): `npx backstage agents` points agents at version-matched docs.
- Three.js: [TSL uniform nodes](./extensions/threejs.md) with `autoAddUniforms`, and `detachAutoAdded()`.
- Core: `sheetObject.onDetach()`; GSAP: [`unregisterGsapAnimation()` / `unregisterGsapScrollTrigger()`](./extensions/gsap.md#unregistering).
- Studio: `studio.initialize({collapseOutlineFolders: true})`.

## From 0.6 to 0.7

0.7 renamed the product from Theatre.js to Backstage.js and published one package. Replace the separate packages with `@unseenco/backstage` and import from its subpaths:

| Former package | Import from |
| --- | --- |
| `@unseenco/theatre-core` | `@unseenco/backstage` |
| `@unseenco/theatre-core-lite` | `@unseenco/backstage/core-lite` |
| `@unseenco/theatre-studio` | `@unseenco/backstage/studio` |
| `@unseenco/theatre-studio-lite` | `@unseenco/backstage/studio-lite` |
| `@unseenco/theatre-dataverse` | `@unseenco/backstage/dataverse` |
| `@unseenco/theatre-react` | `@unseenco/backstage/react` |
| `@unseenco/theatre-threejs` | `@unseenco/backstage/threejs` (extension: `@unseenco/backstage/threejs/extension`) |
| `@unseenco/theatre-gsap` | `@unseenco/backstage/gsap` |
| `@unseenco/theatre-browser-bundles` | `@unseenco/backstage/browser-bundles/*` |

Exported types use the `Backstage*` prefix instead of `Theatre*`.
