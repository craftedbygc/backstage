# Device preview

Ticket: "Resize page with sensible default sizes for mobile + tablet to preview
without resizing browser". Explored 2026-12-23 on `main` at 111d48f0. Ash
agreed the recommendation and decisions the same day. Steps 0–6 and custom
sizes are built and merged into `main`.

## Recommendation: ship a smaller version

Show the page in a **same-origin iframe** inside Studio, at phone and tablet
sizes, driven by the sync that already runs the remote editor window. It's the
only in-Studio option where media queries, `vw`/`vh`, `innerWidth`,
`matchMedia` and fixed elements are all correct, and a hand-driven prototype
already worked on a WebGL + GSAP + page-scroll demo.

The smaller version is: docked mode only, three presets, off by default, and a
clear message when a page can't be framed. Don't ship the "shrink the page's
container" version in any form: it looks right and shows the wrong layout.

![Prototype: the GSAP page mode demo at 390×844 inside docked Studio](./explorations/device-preview-prototype.png)

## What works today, without building anything

**Open in remote mode**, then use the browser's device emulation on the page
window. Studio stays full size in the other window. (Emulating a device on a
page with Studio in it squeezes Studio too.) Each half is existing behaviour,
but I didn't run the two together. Worth three lines in
`docs/guide/manual/studio.md` whatever we decide.

## Options compared

| Option | Real viewport? | Verdict |
| --- | --- | --- |
| Iframe of the same page, Studio in the parent | Yes | **Best.** Page loads twice; some sites refuse framing |
| Sized popup of the page, Studio stays put | Yes | Works around framing refusals, but it's another window to manage and browsers limit how small it goes. Possible fallback |
| Constrain the page's container | **No** | Wrong layout, see below |
| Point people to browser emulation | Yes | Free, and the only one with touch and pixel ratio. Document it now |

## What I tested

A throwaway page (fixed header at `100vw`, a 700px media query, `vw` type,
`matchMedia` picking the variant, a three.js canvas sized from `innerWidth`, a
page-mode sheet), then `/shared/gsap-page-mode/`. Window 1440×900.

**Constraining the container** (docked mode's method: absolute position and
size on `<body>`, `UIRoot/syncDockedPageViewport.ts`), narrowed to 390px:

| | Body at 390px | Iframe at 390px |
| --- | --- | --- |
| `innerWidth` | 1440 | 390 |
| `max-width: 700px` matches | no | yes |
| Heading at `8vw` | 115px | 31px |
| Fixed header width | 1440 | 390 |
| Canvas | 1440×900 | 390×844 |
| Card columns | 3, at 78px each | 1 |

Docked mode has the same limits today at any size: no `resize` event, and
fixed elements and canvases keep the whole window unless the page uses
`studio.ui.onDockedResize`. Adding a `transform` to `<body>` to catch fixed
elements also catches Studio, which lives in `<body>`; its panels collapsed
into the 390px box.

**Iframe.** I loaded the parent as `#backstage-editor`, put an iframe of the
plain URL over the docked viewport, hid the iframe's own Studio and sent the
sync's `editorHello` by hand. Then:

- Edits in the parent reached the frame in under 30ms. Selection followed.
- Setting the playhead to 50% scrolled the frame to 844 of 1688px. Scrolling
  the frame to 300px moved the parent's playhead to 17.8%.
- 390 → 768 → 390 fired `resize` and the media query each time, and the canvas
  followed.
- `/shared/gsap-page-mode/` showed its phone layout, with ScrollTriggers and
  playhead in step and no new errors.

**What broke, and needs building:**

1. The frame starts its own Studio and shows it.
2. **Both copies save to the same `localStorage` keys, last writer wins.**
   After a reload, Studio had the frame's state: hidden, undocked, and the
   chosen variant lost. The remote editor popup shares these keys too.
3. **The chosen variant isn't synced.** It lives in Studio's state, not the
   project's, and `RemoteSync` only sends the project's. With `mobile` picked
   in the parent, the frame had no choice stored.
4. The editor role is read from the URL hash once, at load
   (`RemoteSync.isEditor`), so it can't be switched on from a button yet.
5. Each copy also registers as an agent session and watches the dev server
   (from the code: neither checks for a second window).

## Sequence variants

Studio's chosen variant always overrides the page's own
`setActiveSequenceVariant()`. So a phone-sized preview would show the phone
*layout* with the *desktop* animation, unless we act on it.

Proposal: **the page decides, and Studio follows.** When the preview opens or
changes size, the frame reports the variant its own code picked, and the parent
makes that one active in the outline. No breakpoint settings, and it matches
production because it runs the site's own logic. Clicking another variant still
works and holds until the next size change. A page that never calls
`setActiveSequenceVariant()` sees no change.

Picking a variant shouldn't change the size: variants have free-form names and
Studio has no breakpoints to map them to.

## Decisions (agreed by Ash, 2026-12-23)

1. **Build it, given that some projects can't use it?** Yes, off by default.
   It suits normal sites on a dev server; see the risks for what it won't suit.
2. **Which sizes?** Phone 390×844, Tablet 820×1180, and Full (off), plus a
   rotate button. Scale down to fit, never up. No device list.
   Custom sizes were left out at first and added later (see below).
3. **Should the variant follow the size?** Yes, as above.
4. **Docked only?** Yes. Floating panes would cover the frame, and docked mode
   already has a hole of the right shape. The button docks Studio if needed.
5. **Where's the control?** One button in the toolbar capsule with the dock and
   remote buttons, showing the current size's icon and opening a menu of the
   three. It's the last of the steps in `toolbarCollapse.ts`. (A segmented
   control at first; changed after trying it.)

## Build steps

| # | Step | Size |
| --- | --- | --- |
| 0 | Docs: remote mode plus browser emulation | XS |
| 1 | Quiet "preview" role (`#backstage-preview`): no Studio UI, no saving, no dev server or agent session. Stop the page window behind a remote editor from saving over it too | M |
| 2 | Send the active variant in `RemoteSync`, and let the frame report its own | S |
| 3 | Let a running window become the editor and go back (`isEditor` is fixed at construction) | M |
| 4 | The frame in `DockedViewportSlot`: presets, rotate, scale to fit, toolbar control, load failure message | M |
| 5 | Pause or hide the parent's page while the frame is up; expose the role to host code | S |
| 6 | three.js: scene clicks and the gizmo inside the frame (the extension has remote-editor branches to extend) | M |
| 7 | Tests and docs | S |

**As built (steps 0–2):**

- The role is the frame's `window.name`, `backstage-preview`, instead of a hash:
  hash routers never see it, and it survives navigation inside the frame. See `isPreviewWindow()` in `backstage/shared/src/remoteEditorWindow.ts`.
- The frame asks the editor for its state (`previewHello`), so either can load
  first. It never sends project state.
- The frame reports a variant only for sheets whose page has called
  `setActiveSequenceVariant()`: on connecting, when the pick changes, and 100ms
  after a resize. The switch isn't an undo step.
- The page window takes over the Studio state a remote editor saved once that
  editor closes, so layout and settings changed there are kept.
- Not covered: the DOM highlight overlay lives in Studio's UI, so the frame
  doesn't draw it. Step 6 covers the three.js extension, which doesn't know the
  role yet.

**As built (steps 3–4):**

- No window changes role. An ordinary window *also* sends its state while its
  preview is connected (`RemoteSync._startDriving` / `endPreview`), and stops
  when the frame goes. `Studio.preview` (`studio/src/devicePreview/`) holds
  which window that is.
- The frame's name carries the tab id of its window
  (`backstage-preview=<tab id>`), and the two only talk to each other, so other
  tabs with the project open aren't touched.
- The frame works out its own values from the project's state. During an edit it
  gets only the props that changed: whole values would include defaults the page
  computed from the full-size window.
- While another window shows the page, this one's scroll doesn't move the
  playhead. In docked mode the page behind can have nowhere to scroll, and a
  resize then sent the playhead to 0.
- The playhead that's synced is the sequencer's, also when nothing is selected.
  That was missing from the remote editor too.
- The frame hides its page's scrollbar, so the layout gets all 390px.
- Studio's shortcuts work with focus in the frame, unless a control has it.
- Size and rotation are saved with Studio's layout. They aren't undo steps.
- Two messages: the page can't be framed (or went to another site), and "Not
  connected" when it loads but no Studio starts in it within 6 seconds.
- `/shared/threejs-scenes/` and `/shared/gsap-page-mode/` show correctly. Not
  covered: the DOM highlight and agent screenshots (they show the full-size
  page).

**As built (steps 5–6):**

- The page behind isn't hidden, as the browser already skips painting what the
  frame covers. The cost is the page's own drawing, which only the page can
  stop: `studio.ui.isPageCovered` and `onPageCoveredToggle()`. Studio pauses
  `<video>` and `<audio>` itself. The page counts as uncovered during an agent
  screenshot, so it draws for it.
- `isPreviewWindow()` is exported next to `isRemoteEditorWindow()`.
- The frame still never sends state. It sends what extensions *do* in it through
  the public API (`transaction`, `scrub`, `setSelection`), and the window makes
  the same edits. A gizmo drag is one undo step there. Edits that Studio's own
  code makes in the frame aren't sent.
- During a drag in the frame, and just after, it ignores values coming back.
- Docked mode moved out of the undo history, and a project's first load no
  longer adds an undo step: undoing that removed the project's state.
- The gizmo's mode and space, the view mode and the isolated object are saved
  with the Three.js devtools state, since that is how the toolbar reaches the
  frame. The isolated object is saved as a path of names (`objectPath.ts`).
- Not covered: selecting or hiding an object that isn't registered, in the
  scene inspector, only changes the page behind.

**Sizes (added after step 6, replacing "no custom sizes"):**

- A size comes from three places, by name: Studio's Tablet and Phone, the
  project's `previewSizes` in `backstage.config.json`, then your own
  `ownPreviewSizes` in this browser. Both are settings, edited in the Settings
  pane (`PreviewSizesControl`).
- Dragging the preview's right or bottom edge or the corner, or typing in the
  bar, changes your own size of that preset. Back at the size it has anyway,
  nothing is stored.
- The scale doesn't grow during a drag, so the edge stays under the pointer.
  The frame lets go of the pointer while a button is down in Studio, or it would
  take over drags towards it.
- Deployed sites don't get the project's sizes, as they have no dev server.

Steps 1 and 2 also fix the existing remote editor, so they're worth doing even
if the rest is dropped. **Stop after step 4 and try it on two client sites**
before 5–7.

## Risks

- **Sites that refuse framing.** `X-Frame-Options: DENY` or
  `frame-ancestors 'none'` blocks it, more often on staging than on a dev
  server. Detect it and suggest remote mode.
- **State doesn't carry over.** The frame loads the URL fresh: no open menu, no
  half-filled form, intro animations replay. Hash routers clash with a
  hash-based role, so allow a `window.name` or query flag.
- **Two pages running.** Double the GPU, memory and audio until step 5. I
  didn't measure the cost.
- **It isn't a phone.** Touch, pixel ratio, user agent, mobile browser bars and
  phone performance are unchanged, and a mouse scrollbar takes 15px of width.
  The label should be a size ("Phone · 390"), not a device name.
- **Overlap.** The `threejs-improvements` worktree is changing docked-canvas
  handling. Start step 4 after it merges.

## Leave out

Device frames, a device list, several sizes side by side, network
or CPU throttling, touch emulation, floating mode, and the sized popup (add it
only if framing refusals turn out to be common).
