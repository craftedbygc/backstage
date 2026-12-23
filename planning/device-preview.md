# Device preview

**Status:** built and merged into `main`, including custom sizes. Ash agreed the
plan on 2026-12-23. How it behaves:
[Phone and tablet preview](../docs/guide/manual/studio.md#phone-and-tablet-preview).

## Decisions

- A **same-origin iframe** of the page inside Studio, on the sync that runs the
  remote editor window: the only in-Studio option where media queries, `vw`,
  `innerWidth`, `matchMedia` and fixed elements are all right.
- Never "shrink the page's container" (how docked mode sizes `<body>`): it looks
  right and shows the wrong layout. A `transform` on `<body>` to catch fixed
  elements catches Studio too.
- Built although some sites refuse framing: off by default, docked only
  (floating panes would cover the frame), with a message when it can't load.
- Phone, Tablet and Full plus rotate, scaled down to fit and never up. Custom
  sizes were added later.
- The page's own code picks the sequence variant and Studio follows, so there
  are no breakpoint settings. Picking a variant doesn't change the size:
  variants have free-form names.
- One toolbar button with a menu. A segmented control was tried and dropped.

## How the two windows work

Code: `studio/src/devicePreview/`, `RemoteSync`, and `isPreviewWindow()` in
`backstage/shared/src/remoteEditorWindow.ts`.

- The role is the frame's `window.name`, `backstage-preview=<tab id>`, not a URL
  hash: hash routers never see it, it survives navigation in the frame, and
  other tabs with the project open aren't touched.
- The frame saves nothing and has no dev server or agent session: two copies
  would write the same `localStorage` keys, last writer wins.
- No window changes role: an ordinary window also sends its state while its
  preview is connected (`RemoteSync._startDriving` / `endPreview`).
- The frame asks for the state (`previewHello`), so either can load first. It
  never sends project state.
- What extensions _do_ in the frame through the public API (`transaction`,
  `scrub`, `setSelection`) is sent back and repeated in the window, as one undo
  step per gizmo drag. Edits by Studio's own code in the frame aren't sent.
- The frame works out its own values from the project's state. During an edit it
  gets only the changed props: whole values would include defaults the page
  computed from the full-size window. It ignores values coming back during a
  drag and just after.
- While another window shows the page, this one's scroll doesn't move the
  playhead: the page behind a docked preview can have nowhere to scroll, and a
  resize sent the playhead to 0.
- The page behind isn't hidden, as the browser skips painting what's covered.
  Only the page can stop its own drawing (`studio.ui.isPageCovered`). It counts
  as uncovered during an agent screenshot, so that it draws for it.
- The toolbar reaches the frame through saved state, so the gizmo's mode and
  space, view mode and isolated object live in the Three.js devtools state.
- While a button is down in Studio the frame ignores the pointer, or it would
  take over drags. The scale doesn't grow during a resize drag.
- "Not connected" shows if no Studio starts in the frame within 6 seconds.

## Known gaps

- The DOM highlight overlay is in Studio's UI, so the frame doesn't draw it.
- Agent screenshots show the full-size page, not the preview.
- In the scene inspector, selecting or hiding an unregistered object only
  changes the page behind.
- It isn't a phone: touch, pixel ratio, user agent, browser bars and speed are
  unchanged. Label sizes, not device names. Remote mode plus browser emulation
  is the way to get touch.

## Untested

- Real client sites (the plan was to try two).
- The cost of two copies of a page running (GPU, memory).

## Left out

- A sized popup window of the page: it works around framing refusals, but is
  another window to manage. Add it only if refusals turn out to be common.
- Device frames, a device list, several sizes side by side, network or CPU
  throttling, touch emulation, and floating mode.
