# Backstage.js changelog

## Unreleased

- Breaking changes
  - **Core, Core Lite:** Removing an object ends the listeners on it:
    `onValuesChange()`, and `onChange()` on its props or on a visitor control.
    `sheet.unload()` also ends `onChange()` on the sheet's sequences. They used
    to go on, and kept about 10 KB per object in memory. If you make the object
    or sheet again, listen to the new one. `onChange()` on a prism of your own
    still lasts until you stop it. See
    [Listeners](https://backstage.unseen.co/docs/guide/build/lifecycle#listeners).
- New features
  - **Studio, Studio Lite:** Press `?`, or **View** next to **Keyboard
    shortcuts** in **Settings**, to list every shortcut, with the keys your
    computer uses. The ones your site has turned off are marked, and `?` does
    nothing after `studio.disableKeyboardShortcuts()`. See
    [Keyboard and mouse](https://backstage.unseen.co/docs/guide/studio/shortcuts).
  - **Studio:** Merge floating panes into one with tabs: drag a pane onto
    another's title bar, or press **Combine all panes** in a pane's bar. It
    works for Outline, Details, the sequencer and extension panes. Drag a tab
    along the bar to reorder it, or off the bar to take its pane out again. See
    [Merge floating panes](https://backstage.unseen.co/docs/guide/studio/settings-and-layout#merge-floating-panes).
  - **Studio, Studio Lite:** `studio.initialize({layout: 'single-pane'})` shows
    one floating pane instead of Outline and Details: every object is a folder
    with its props in it. `paneAnchor` sets where it starts. With
    `layout: 'details-only'` that pane is all there is, for a site's visitors.
    See
    [One pane instead of many](https://backstage.unseen.co/docs/guide/lite/single-pane).
  - **Studio, Studio Lite:** Light mode. Studio follows your computer's light or
    dark setting, live, so it opens light if that's what your system is set to.
    **Colour mode** in **Settings** → **You** picks one instead. An accent
    colour that is too pale to read on white is darkened there, except on
    buttons. See
    [Colour mode](https://backstage.unseen.co/docs/guide/studio/settings-and-layout#colour-mode).
    Extension panes switch too if they use Studio's classes and `--studio-*`
    properties; one with its own light text needs to change to them.
  - **Studio, Studio Lite, dev server:** Themes. `studio.initialize({theme})`,
    or `settings.theme` in `backstage.config.json`, sets Studio's colours for
    dark and light, corners, fonts, text size and row heights. Setting `panel`
    moves the other backgrounds with it, a theme for one colour mode keeps
    Studio in that mode, and on a local page Studio warns about text that is
    hard to read. `accentHex` still works, as short for `theme: {accent}`. There
    is a `backstage-theme` skill for coding agents. See
    [Themes](https://backstage.unseen.co/docs/guide/extend/themes).
  - **Core, Core Lite:** Visitor controls. `controls([orb.props.size])` from the
    new entry point `@unseenco/backstage/controls` lets a page's visitors change
    the props you list, with inputs you make yourself and no Studio. Their
    values go on top of saved ones and keyframes, are never written to the
    state, and can be reset, kept in `localStorage` or put in a link.
    `describeProps()` gives a prop's type, label, range, step and options. See
    [Visitor controls](https://backstage.unseen.co/docs/guide/build/visitor-controls).
  - **Core, Core Lite:** A ready-made panel for visitors. `<bs-panel>` from
    `@unseenco/backstage/controls/elements` makes a slider, colour picker,
    switch, menu or text field for each prop you give `controls()`, in any
    framework and without Studio. It takes a theme like Studio's, or CSS
    variables and `::part()`. `createControl()` makes one control for a layout
    of your own. See
    [Visitor panel](https://backstage.unseen.co/docs/guide/build/visitor-panel).
  - **Core, Studio:** Custom prop types. `types.custom()` gives a built-in type
    its own control, or makes a new kind of value that saves, animates and
    undoes like the rest. The control is plain DOM or any framework: register it
    with `studio.extend({propEditors: [definePropEditor({…})]})`. Agents can
    read and set these props too. See
    [Custom prop types](https://backstage.unseen.co/docs/guide/extend/custom-props).
  - **Core, Core Lite, Studio:** `types.gradient()`, a prop for a gradient with
    any number of colours. In Studio you add, drag and remove them on a bar,
    with the colour picker below it. The value goes in any CSS gradient as it
    is, `` `linear-gradient(${colors})` ``, and it animates, also between
    gradients with a different number of colours. `sampleGradient()` gives the
    colour at one place, and `gradientTexture()` a texture for Three.js.
    `<bs-panel>` has a control for it, and agents can set it. See
    [Gradients](https://backstage.unseen.co/docs/guide/build/prop-types#gradients).
  - **Three.js:** Scenes registered with `autoAddObject()` have an `environment`
    prop: drop an `.hdr` file on it in Studio to light the scene, with a preview
    of the file. `hdrFile()` and `loadHdr()` do the same for a prop of your own.
    See
    [Environment maps](https://backstage.unseen.co/docs/guide/integrations/three-js#environment-maps).
  - **Core, Studio:** `types.file()` takes `accept: ['.glb']`, the file
    extensions people can pick or drop.
  - **Core, Studio:** Play a whole sheet on another sheet's timeline, such as a
    background that several pages share. Click **+** in the sequencer, or
    right-click the sheet in the outline and choose **Add sheet to sequence…**,
    then move, stretch, trim or loop it like any animation clip. **−** on its
    row removes it. It plays without Studio too, and agents can add these clips
    over MCP. If your code also plays the other sheet, the one that moved last
    leads. See
    [Whole sheets](https://backstage.unseen.co/docs/guide/studio/animation-clips#whole-sheets).
  - **Studio, versions:** A custom `RemoteVersionsProvider` can set `inBrowser`
    for versions that only this browser sees. Studio then says so in the
    Versions panel and Save version, and asks for no name.
  - **Studio:** `studio.disableKeyboardShortcuts()` turns off all of Studio's
    keyboard shortcuts, the Three.js 3D view's included, and
    `studio.enableKeyboardShortcuts()` turns them back on.
  - **Studio, Studio Lite:** Details buttons can go next to a prop. Give a
    button in `studio.addDetailsButtons()` `before` or `after`, such as
    `after: box.props.material.color`. Without them it is at the bottom, as
    before. See
    [Next to a prop](https://backstage.unseen.co/docs/guide/extend/details-buttons#next-to-a-prop).
  - **Studio, Studio Lite:** A tour of Studio. It's offered the first time
    someone opens Studio, and points at the outline, Details, the sequencer and
    saving in turn. **Start tour** in **Settings** or `?backstage-tour` in the
    page's address starts it again. `studio.initialize({tour: false})` stops the
    offer, and `layout: 'details-only'` never has it. See
    [Take the tour](https://backstage.unseen.co/docs/guide/studio/#take-the-tour).
- Changes
  - **Studio:** A short hex colour doubles each digit, as in CSS: `#f80` is
    `#ff8800`. It was read as `#f80f80`.
  - **Studio:** Text on a button in a custom accent colour is black or white,
    whichever reads better. On dark it was white for more mid-tones, some of
    them hard to read.
  - **Studio:** Some small, faint text is a little stronger on dark, so it meets
    WCAG AA: bar labels and lengths in the sequencer, frame numbers between
    seconds, a keyframe popover's prop path, shortcuts on a highlighted menu
    item, and the merge dialog's scale and empty values.
  - **Studio:** The sequencer's previous and next keyframe arrows are always
    shown beside the diamond, and are a little larger.
  - **Studio:** Clicking an object in the outline or the sequencer while the
    Versions pane is open switches back to Details.
  - **Core:** A linear keyframe segment gives exact values, such as `3.3` where
    it gave `3.2999974`.
- Performance
  - **Core, Core Lite, Dataverse:** The runtime is rewritten where it was slow,
    with the same API. Pages start faster, playing takes far less time per
    frame, and objects use less memory:

    |                                             | Before   | After   |      |
    | ------------------------------------------- | -------- | ------- | ---- |
    | Start 1,000 objects with 10 props           | 334 ms   | 70 ms   | 4.8× |
    | Add 60 instances of a sheet with 20 objects | 1,535 ms | 63 ms   | 24×  |
    | Play 200 objects with 10 props, per frame   | 1.29 ms  | 0.20 ms | 6×   |
    | Play 1,000 objects with 3 props, per frame  | 8.9 ms   | 0.42 ms | 21×  |
    | Edit one value on a sheet with 500 objects  | 5.5 ms   | 0.73 ms | 7.5× |
    | Memory per object with a listener           | 56 KB    | 19 KB   | 2.9× |
    | Size of core, minified and gzipped          | 59 KB    | 50 KB   | −15% |
    | Size of core-lite, minified and gzipped     | 34 KB    | 27 KB   | −20% |

    Times are medians on a fast desktop (i9-14900HX, Node 26).

  - **Values:** An object works out its values in two steps: what an edit
    changes, and what the playhead changes. Only the second runs every frame,
    and an edit reaches only the objects it changes.
  - **Starting:** The time no longer grows with the square of the number of
    objects, or of instances of a sheet.
  - **Dataverse:** Prisms and atoms are rewritten to be smaller and check less.
    Reading a prism that nothing listens to calculates each prism below it once,
    not once for every prism that reads it.
  - **Size:** Core and core-lite no longer include lodash.
- Bug fixes
  - **Studio:** Keyframes and clips are no longer drawn out of place when the
    sequencer opens zoomed in, past the start of the sequence, before it has any
    rows (a page whose objects are made after it loads).
  - **Studio:** Files picked for a `types.file()` prop, and images and files in
    keyframes, no longer disappear when the page reloads, and are in the
    exported zip.
  - **Core, Core Lite:** `initialValue`, variants and visitor controls replace a
    path as a whole. They used to merge its points with those of the saved one.
  - **Studio:** Replacing the file of an image or file prop is one undo step. It
    used to be two, the first of which left the prop empty.
  - **Core, Core Lite:** Setting `initialValue` again to an object you changed
    in the meantime, such as a mesh's `position`, shows the new values. It did
    nothing while something listened to the object.
  - **Dataverse:** Listeners of a prop of a class instance in an atom, or of the
    `length` of a list, are called when it changes. A prism that depends on
    itself logs one error that says so, instead of thousands.
  - **Core, Core Lite:** Calling `unload()` again on a sheet you had unloaded no
    longer removes the sheet that replaced it.
  - **Core Lite:** `val()` and `onChange()` work on `sheet.sequence.pointer`.
    They threw an error.
  - **Core, Core Lite, Studio:** A variant's path or `types.custom()` value now
    replaces the default variant's whole, as does an object's own value over a
    shared one in Studio. The two were mixed: a variant's path of two points
    over a default of three played with the third point still in it.
  - **Studio:** The thumbnail of an image prop is no longer broken when you
    reload with its object selected, and a custom editor gets its asset's URL
    once the project has loaded.
  - **Core, Core Lite, Studio:** Without `assets.baseUrl`, assets are looked for
    at the site root. Their URLs started with `undefined/`. A `baseUrl` of `/`
    or one ending in `/` no longer gives two slashes.
  - **Studio:** `assets.baseUrl: ''` means the site root, as the guide says:
    Studio shows the files served there and drops its browser copies of them.
  - **Studio:** A server that answers a missing file with its web page no longer
    makes Studio drop its only copy of it, or put the page in the exported zip.
  - **Three.js:** The Wireframe, Normals and Clay views draw every mesh in its
    own shape with `WebGPURenderer`. Meshes whose materials had different
    `positionNode`s could get each other's, which showed up as huge spikes.
  - **Three.js:** Memory no longer grows with `WebGPURenderer` while the
    playhead moves in orbit mode with a path, or an object on a path, selected.
    Studio drew the path with new meshes every time, and the renderer kept them
    all.
- Docs
  - The **On this page** links can be clicked again on wide screens.

## 0.8.1-dev.4

- Breaking changes
  - **Studio:** Change of default: Studio now opens docked, with your page
    shrunk into the space between the panes, in full and Lite. **Float panels**
    in the toolbar brings back the floating layout, and Studio remembers it. A
    canvas sized from the window needs `studio.ui.fitDockedCanvas()` (the
    Three.js extension already does this).
  - **Studio, versions server:** Links that carry an access key are now
    `#backstage=bs_site_…` instead of `#gui=…`. Studio takes a key from any
    param, so old links still work on sites that load Studio on `gui`.
  - **Studio Lite:** Exporting and publishing keep a project's sequences. Studio
    Lite used to leave them out, which lost the keyframes of a project animated
    in full Studio.
- New features
  - **Studio, versions server:** **Request publish** on a remote version asks
    the developers to publish it. They get a notification with **Review** and
    **Dismiss request**, the first answer counts for everyone, and the person
    who asked is told once the version is live. If you host your own versions
    server, apply its new migration before you deploy it.
  - **Studio, dev server:** **Save version** works with only the dev server
    running. Versions are kept on your computer, out of git: preview them, and
    press **Use this version** to go back to one. With remote versions set up
    too, choose where to save, and **Share…** moves one to the server.
  - **Studio:** `Alt`/`Option` + `←` / `→` moves the selected keyframes by a
    frame, with `Shift` by ten. See
    [Keyboard shortcuts](https://backstage.unseen.co/docs/guide/studio/shortcuts).
  - **Studio:** The graph editor's list has a title with a button that closes
    the editor, and each row has a button that removes its curve. Point at or
    focus a row to fade the other curves.
  - **Core, Studio, Three.js:** Camera paths. A `types.path()` prop is a line in
    space that a clip moves a camera, or any object, along. Draw it in orbit
    mode or by dragging the camera's own view, drag dots on the timeline to go
    faster or slower or to wait, and blend between looking ahead, at a point and
    at an object you pick in the scene. `pathFromGLB()` starts one from a
    Blender camera or curve, and `samplePath()` plays one from code. Agents can
    change paths and put objects on them over MCP. See
    [Camera paths](https://backstage.unseen.co/docs/guide/studio/camera-paths).
  - **Three.js:** The **Camera view** pane shows what the scene camera sees
    while you work in orbit mode, docked or floating. Resize the pane to see the
    camera's view at other shapes, as if your canvas had them, and drag in it to
    move or aim the camera. While it is open, `devtools.render()` can call its
    callback twice in a frame. See
    [Camera view](https://backstage.unseen.co/docs/guide/studio/viewport#camera-view).
  - **Studio:** Select several objects: `Ctrl`/`Cmd` + click adds one, `Shift` +
    click selects a range, and `Ctrl`/`Cmd` + click on a folder takes all that's
    in it. Details shows a section for each, and **Shared props** on top edits
    the props they have in common, in one undo step: drag a number to move each
    value by the same amount, or type to set them all. See
    [Several objects](https://backstage.unseen.co/docs/guide/studio/editing-props#several-objects).
    Extensions that read only `studio.selection[0]` now more often miss objects.
  - **Three.js:** `Ctrl`/`Cmd` or `Shift` + click in the scene selects several
    objects, with a box around each. The gizmo is on the last one clicked.
  - **Studio:** Clicking a prop in the sequencer shows it in Details: collapsed
    folders on the way to it open, and Details scrolls to it if it's out of
    view.
  - **Dev server:** With MCP on, the dev server offers to add itself to Claude
    Code when it starts, and says nothing once it's there. It tells you when
    Claude Code has an old token or another server's address, and offers to
    update it. Without a terminal, run the new `npx backstage mcp add`.
  - **Studio:** The agent button shows as disconnected, with how to fix it, when
    a dev server that had MCP on stops answering.
  - **Core:** `isStudioRequested()`, from the new entry point
    `@unseenco/backstage/studio-requested`, says whether the URL asks for
    Studio, so a site can decide whether to load it. `?backstage` (or a param
    name of your own) turns it on for the browser tab, `?backstage=0` turns it
    off. See
    [Load Studio from the URL](https://backstage.unseen.co/docs/guide/ship/studio-on-a-live-site#load-studio-from-the-url).
- Changes
  - **Studio:** While the sequencer is filtered, `Shift` + `←` / `→` and the
    previous / next keyframe buttons only visit keyframes on the rows it shows.
  - **Three.js:** The gizmo has new handles to move, rotate and scale: softer
    colours that stay apart for colour-blind people, an outline that shows on
    light and dark scenes, arrows on one side only, and a circle in the middle
    to drag in all directions. The handle under the pointer turns yellow, and
    the others fade during a drag. The gizmo on camera paths matches.
  - **Three.js:** The orbit camera no longer shows the scene's fog. Turn it on
    with **Fog** in the View menu.
  - **Three.js:** The scene inspector's tabs count objects and textures, with
    the textures' total GPU memory. Its details area can be resized, and the
    search field has an icon. Italic unnamed objects are no longer clipped.
- Performance
  - **Core Lite, Studio Lite:** Lite has no sequencing code left in it: no
    interpolation, easing, playback, animation clips, GSAP and Anime.js support,
    scroll drivers or sequence editing. Minified and gzipped, `core-lite` goes
    from 45 to 32 KB and `studio-lite` from 593 to 571 KB. A page with
    `core-lite` no longer listens to scroll and resize for sequences.
  - **Core:** 5 KB smaller too (minified and gzipped).
- Bug fixes
  - **Core:** Calling `sheet.object()` or `sheet.props()` again with an equal
    config no longer throws when its prop types are made inline, such as
    `types.number(0, {range: [0, 1]})` in a React component. A custom
    `interpolate` or `nudgeFn` still has to be the same function each time.
  - **Core:** After `obj.reconfigure()`, calling `sheet.object()` with the new
    config no longer throws, and the old config is no longer accepted as
    unchanged.
  - **Core:** `{reconfigure: true}` in `sheet.object()` and `sheet.props()` now
    works in production builds. They used to keep the old props there, without
    saying so.
  - **Studio:** With a sequence variant such as `mobile` showing, typing a new
    sequence length or dragging its end now changes that variant. It used to
    change `default`'s length.
  - **Studio, dev server:** On a `*.local` page, or any other address the dev
    server doesn't accept, the browser console now says why Studio isn't
    connected and how to allow the address (`allowedHosts`, or
    `backstage dev --origin`). It used to say nothing, or ask for a token.
  - **Studio:** After **Edit from this version** with a version older than the
    state file, reloading no longer asks whether to keep the browser's state or
    the file's. **Undo** after deleting the version you're previewing takes the
    "deleted" warning away.
  - **Studio:** Pressing a toolbar button again closes the popover it opened:
    agent, account, Publish and Reset state.
  - **Core Lite, Studio Lite:** Setting the value of a prop that was animated in
    full Studio now sets its static value, which is what Lite shows. It used to
    add a keyframe that Lite can't show.
  - **Studio Lite:** On a page with full core, keyframes play as they do without
    Studio. Loading Studio Lite used to turn them off, and let you save static
    values that were hidden behind them once Studio was gone. Props with
    keyframes are now read-only there and say why.
  - **Studio:** With full core and Studio in Lite mode, an agent's `setStatic`
    on a prop with keyframes is refused with a reason. It used to save a value
    that didn't show.
- Docs
  - The [docs](https://backstage.unseen.co/docs/) are rewritten and reorganised
    by what you're doing: Studio, building, agents, shipping. They have pictures
    of Studio, demos that run in the page, and pages on working with an agent.
    Page addresses have changed.

## 0.8.1-dev.3

Everything since 0.8.1-dev.0. It includes 0.8.1-dev.1 and 0.8.1-dev.2, which had
no entries of their own.

- Breaking changes
  - **Core:** Removed the unstable `__actions__…` option of `sheet.object()` and
    `sheet.props()`. Use `studio.addDetailsButtons()`.
  - **Core:** Removed audio support: `sequence.attachAudio()` and its docs page
    are gone. To follow a sound, set `sequence.position` from its current time.
  - **Studio:** `studio.createPane()`, `studio.destroyPane()` and the
    `PaneInstance` type are gone. Use `studio.panes.open()` and
    `studio.panes.close()`. A pane opens once unless its definition sets
    `multiple: true`, and panes left open in an earlier version start closed.
  - **Three.js:** `@unseenco/backstage/threejs/extension` no longer exports its
    own copies of Studio's types. Import `IExtension` (it was
    `BackstageExtension`), `ToolConfig` and `ToolsetConfig` from
    `@unseenco/backstage/studio`.
  - **GSAP:** Removed the deprecated `applyScrollTriggerDefaults` option of
    `configureBackstageGsap()`, which did nothing.
- New features
  - **Studio, dev server:** Claude Code can read and edit the open Studio over
    MCP (`mcp: true` on the Vite plugin, or `backstage dev --mcp`). Its edits
    are a preview you apply or discard, and it can take screenshots of the page.
    `npx backstage agents` installs a skill for it.
  - **Studio:** Sign in with Google for remote versions, instead of an access
    key, and connect an agent to a deployed site. People who sign in can rename
    and delete only their own versions. Your account and connected agents have
    buttons in the toolbar.
  - **Versions server:** Google sign-in, a connector for agents with
    organisation auto-connect, switches for both on the admin page, wildcards in
    a site's allowed origins (local ports, deploy previews), and
    `backstage-versions account member list` and `remove`.
  - **Studio, dev server:** A Settings pane, with preferences of your own and
    project settings that are saved in `backstage.config.json`.
  - **Studio:** Phone and tablet preview: **Page size** in the toolbar shows the
    page at 390 × 844 or 820 × 1180 in docked Studio, with rotate. Media queries
    and viewport units are right for the size, and Studio follows the sequence
    variant the page picks there. Picking, gizmo and orbit camera work in the
    preview.
  - **Studio, Dev server:** Preview sizes can be changed: drag the preview's
    edges or type a size, which is kept in your settings. The `previewSizes`
    setting in `backstage.config.json` changes or adds sizes for everyone on the
    project.
  - **Studio, Core:** `studio.ui.isPageCovered` and
    `studio.ui.onPageCoveredToggle()` tell your page that the preview covers it,
    so it can stop drawing. `isPreviewWindow()` is true in the preview itself.
  - **Studio:** Docking or floating Studio is no longer an undo step, and undo
    can no longer remove a project's state by going back past the page load.
  - **Three.js:** The gizmo's mode, world/local space, the view mode and what's
    isolated are remembered per scene, and work in the phone and tablet preview.
  - **Core, Studio:** Springs and bounces. A keyframe's `ease` can be
    `{type: 'spring', bounce}` or `{type: 'bounce', count, height}`, fitted to
    the time until the next keyframe. Pick them in the easing popover, next to
    Curve and Hold, or type `spring(0.5)` or `bounce(3, 0.25)`. The graph editor
    draws them, and agents can set them (`spring`, `softSpring`, `elastic`,
    `bounce`, or your own numbers).
  - **Studio, dev server:** Ease presets. Press **+** in the easing popover to
    save an ease for everyone on the project; right-click it to rename, replace
    or delete it. They live in `settings.easePresets` of
    `backstage.config.json`, and you can add more with
    `studio.initialize({easePresets})`. Agents can use them by name.
  - **Studio:** Says when a newer version of `@unseenco/backstage` is on npm. It
    asks the registry at most once a day, on local pages or with the dev server,
    sending no project data. Turn it off under **New version notices** in
    Settings.
  - **Studio:** `studio.addDetailsButtons()` adds your own buttons to the
    Details pane, for one object, a sheet, or every object a function picks.
    Callbacks get the object, sheet, project and `studio`, and can be async.
  - **Core, Studio:** Shared objects. Give `sheet.object()` the new `shared`
    option, and objects with the same shared key show the same static values on
    every sheet. Editing one in Studio changes them all, unless you override a
    prop on one sheet. See
    [Shared objects](https://backstage.unseen.co/docs/guide/build/shared-objects).
  - **Three.js:** The `autoAdd*` helpers (except `autoAddCameraSwitcher()`) take
    the `shared` option too, and `autoAddObjects()` shares a whole model. A
    material used by meshes on several sheets is shared between them by itself;
    before, this threw an error. One `Object3D` can be on several sheets, and
    has the values of the scene that is being rendered. See
    [The same object in several scenes](https://backstage.unseen.co/docs/guide/integrations/three-js#the-same-object-in-several-scenes).
  - **Studio:** New `studio.panes` opens, closes, toggles and lists extension
    panes. Panes can set a `title`, `icon`, `minSize`, `defaultPosition` and
    `height: 'auto'`, and a `{type: 'Pane', pane: 'my-pane'}` toolbar item opens
    and closes one. Opening and closing panes is no longer an undo step.
  - **Studio:** In docked mode extension panes sit in a resizable column between
    the page and Details, as tabs when there are several, instead of covering
    the page. Any pane can be floated and docked again.
  - **Studio:** Panes keep their own state: `pane.state` and `pane.setState()`,
    typed with the new `definePane()` helper. It survives closing, docking,
    reloads and hot reload.
  - **Studio:** A pane's `mount` can be async, gets a `signal` for cleaning up,
    and no longer has to return a function. `studio.extend()` returns a function
    that removes the extension.
  - **Studio:** `styles: 'page'` puts a pane's content in your page's DOM, so
    Tailwind, CSS modules and CSS-in-JS work in it.
  - **Studio:** New experimental `studio.ui.renderProp(pointer, node)` shows a
    prop as the details pane does, in a pane or anywhere on the page.
  - **Studio:** Extension panes can look like Studio: `bs-*` CSS classes for
    buttons, inputs, segmented controls and rows, and a documented list of
    supported `--studio-*` custom properties.
  - **Core, Studio:** Add objects in Studio. Register a factory with the new
    `sheet.factory(name, create)`, and the outline gets a plus and a **New**
    menu beside the sheet, with **Duplicate** and **Delete** for the objects
    made there. They are saved with the sheet and made on the live site too, and
    merges keep what two people added. See
    [Objects made in Studio](https://backstage.unseen.co/docs/guide/build/object-factories).
  - **Three.js:** New `addObjectFactories(scene, sheet)` lets people add an
    empty point, a light or a primitive mesh in Studio. `addObjectFactory()`
    does it for objects of your own.
  - **Core, Studio:** Animation clips. Play one object's keyframes on another
    object, on any sheet: right-click it and choose **Add animation from…**.
    Move, stretch, trim and loop the clip on the timeline, and choose whether it
    replaces the object's values or adds to them. Double-click a clip to edit
    its keyframes in place while you scrub the page: every clip that plays them
    changes. Coding agents can add, change and remove clips too. See
    [Animation clips](https://backstage.unseen.co/docs/guide/studio/animation-clips).
  - **Dev server:** `npx backstage resolve` resolves the `revisionHistory`
    conflict git reports when two branches both saved a state file.
  - **Three.js:** `autoAddObject()` also creates a `rendering` object
    (`castShadow`, `receiveShadow`, `renderOrder`) for meshes, lines, points and
    sprites, a `light` object (colour, intensity, range, cone, target, shadow
    settings) for lights, and a `scene` object (background, environment, fog)
    for scenes. `exclude` and `include` take a
    `{transform, material, uniforms, light, scene, rendering, morphs}` map.
  - **Three.js:** New `autoAddObjects(root, sheet, options)` registers a whole
    model or scene in one call. Keys follow the node names, with `namespace`,
    `filter` and `getOptions` to control them, and it returns a `detach()`.
  - **Three.js:** New `autoAddRenderer()` registers a renderer's tone mapping
    and exposure, for `WebGLRenderer` and `WebGPURenderer`.
  - **Three.js:** More material props: specular, shininess, anisotropy,
    dispersion, clearcoat normal scale, iridescence thickness, point size,
    dashes, flat shading, tone mapped and others.
  - **Three.js:** A scene can have several cameras (`cameras` in a
    `buildExtension()` scene). The toolbar gets a Camera menu, and the devtools
    get `switchCamera()`, `getActiveCameraName()` and `onCameraSwitch`.
  - **Three.js:** Orbit mode tools: Frame and Isolate for the selected object
    (also `devtools.frame()` and `devtools.isolate()`), and a View menu with
    shaded, wireframe, normals and clay shading, a selection box toggle
    (`selectionBox: false` starts without it) and light helpers.
  - **Three.js:** Scene inspector pane, opened from the toolbar in either camera
    mode. It shows every object in the active scene with search, hide, frame and
    isolate, geometry, material and texture details of the selected object, its
    compiled shaders, shader errors (WebGL), and a texture list with memory
    estimates and a viewer. `stats: true` adds live renderer stats.
  - **Three.js:** New `@unseenco/backstage/threejs/r3f` for React Three Fiber:
    `<BackstageDevtools />` adds the devtools to a `<Canvas>`, and
    `useAutoAdd()` and `useAutoAddObjects()` register what your components
    render.
  - **Three.js:** New `autoAddCameraSwitcher()` cuts between cameras with
    keyframes, in production too. Pass it to a `buildExtension()` scene as
    `cameraSwitcher` to follow the cuts in Studio.
  - **Three.js:** New `devtools.render(callback)`: post-processing passes that
    hold your camera draw the orbit view without changes.
  - **Three.js:** New `configureBackstageThreejs({materials: 'separate'})` gives
    every named material its own object from the start, so sharing one later
    doesn't lose its values. `moveMaterialState()` moves the values of an
    existing project.
  - **Three.js:** Morph targets get a `morphs` object, HDR colours an intensity
    prop, and `textureTransforms: true` adds repeat and offset for a material's
    textures.
  - **Three.js:** TSL uniforms named with `setName()` are found in a material's
    nodes. Props that a node replaces are listed under "Overridden by nodes".
  - **Three.js:** Orbit mode has gizmo snapping (`snap`), shadow camera frustums
    with the light helpers, and keys over the canvas: F, W, E, R and Escape
    (`shortcuts: false` turns them off).
  - **Three.js:** In Studio's docked mode the canvas is fitted to the docked
    viewport automatically (`fitDockedCanvas: false` turns it off,
    `onViewportResize` reports the new size). New `controlsElement` option for
    pages where HTML covers the canvas.
  - **Three.js:** Objects show their type (`Mesh`, `PointLight`, …) in the
    outline and the details panel.
  - **Studio, Core:** `sheet.object()` takes a `typeLabel` option, a short type
    name shown beside the object in the outline and at the head of the details
    panel.
  - **Studio, Core:** `types.number(value, {display: 'degrees'})` shows an angle
    in degrees and stores radians. `types.compound(props, {groups})` puts props
    under collapsible headings in the details panel.
  - **Studio:** New `studio.ui.fitDockedCanvas(canvas)` fits any canvas to the
    docked viewport.
  - **Studio:** Toolbar flyout items can set `checked` and `separatorBefore`.
    Extension panes open above the other panes instead of behind them.
  - **Anime.js:** New `@unseenco/backstage/animejs` (AGPL-3.0).
    `registerAnimeAnimation()` puts Anime.js animations, timelines, timers and
    `waapi.animate()` animations on a sheet's sequence, and
    `registerAnimeScrollObserver()` shows `onScroll()` observers as read-only
    bars in page mode. Works with Anime.js v4.2+ and v5. Sheets take
    `animejs: true`.
  - **GSAP:** `registerGsapAnimation()` takes `callbacks` to run an animation's
    own callbacks during sequence playback.
  - **Anime.js:** `autoRegisterAnimeAnimations()` registers animations created
    paused (`autoplay: false`) as they are made, without a
    `registerAnimeAnimation()` call for each. Opt in; it uses Anime.js'
    undocumented `globals.editor` hook and steps aside if that is taken.
  - **GSAP:** `autoRegisterGsapAnimations(gsap, sheet)` registers animations
    created with `paused: true` as they are made, without a
    `registerGsapAnimation()` call for each. Opt in.
  - **GSAP / Anime.js:** Ease a whole clip from its right-click menu or its
    details, on top of the eases inside the animation. Coding agents can do it
    with `setEasing`.
  - **GSAP / Anime.js:** Clips of animations that loop forever repeat when you
    resize them instead of slowing down. Their speed is the new "cycle length"
    in the clip's details. Clips already saved play as before until you resize
    them.
  - **GSAP / Anime.js:** The labels of a timeline show on its clip and are
    snapped to. They move with the child they were written beside when you
    retime it.
  - **GSAP / Anime.js:** Unfold a tween with a stagger or keyframes to see when
    each target or property moves.
- Changes
  - **Studio:** The toolbar drops its labels to fit narrow windows.
  - **Studio:** Editing a value no longer re-renders every prop in the Details
    pane, so dragging on the page is smoother.
  - **Studio:** Remote versions use Unseen's new hosted server by default.
  - **Dev server:** `backstage dev` says when the Backstage block in your
    `AGENTS.md` is from an older version.
  - **Studio:** The remote editor window opens with the size and position you
    last left it at.
  - **Studio, dev server:** State files have one keyframe per line, so diffs are
    shorter. Each file is reformatted the next time you save it.
  - **Studio:** The sequencer's grid now defaults to 60 sub-units per unit (was
    30), and the frame rate can be changed from the sequencer's title bar
    (undoable, saved with the sheet). Sequences that already store a value keep
    it. Sequences saved without one get the finer grid; keyframe positions are
    stored in units and don't move.
  - **Core:** Playing a sequence takes about a tenth of the CPU time per frame
    it did (16.1 ms to 1.6 ms for 2,600 animated props), and uses less memory.
  - **Studio:** The unsaved changes dialog tags the changes an agent made, and
    can show only those. A prop you edit yourself afterwards loses the tag.
  - **Studio Lite:** Agents can connect to a Backstage Lite page over MCP, to
    read it, set static values and take screenshots. The animation tools say
    that they don't work there.
  - **Studio:** Agents can edit every variant of a sheet, not only `default`:
    their tools work on the variant Studio shows, and the new `showVariant` tool
    switches it. Your own edits in a variant are kept when you discard an
    agent's preview, as in `default`.
  - **Studio:** Agents' `bounce` and `elastic` easings no longer add keyframes
    inside the tween, and aren't limited to number props.
  - **Dev server:** The MCP server tells agents more about how to work in
    Studio, for those without the `backstage-studio` skill.
  - **Three.js:** Existing meshes, lights and scenes get new props (`rendering`,
    `light`, `scene`, more material props) the next time they are registered.
    Saved values are untouched. Pass `exclude` to leave any of them out.
  - **Three.js:** Lights no longer get `rotation` and `scale` props, since
    three.js ignores them (a directional or spot light aims at its target).
    Ambient lights and light probes get no transform props. Scenes get none
    either.
  - **Three.js:** `autoAddCamera()` no longer adds a hidden box mesh to the
    camera. In orbit mode cameras, lights and empty groups are picked by
    position instead.
  - **Three.js:** Registering a material no longer changes it. Colours keep
    their exact value until you edit them (no 8-bit rounding, no clamping of HDR
    colours), and `attenuationDistance: Infinity` stays infinite.
  - **Three.js:** The orbit camera starts from the camera's world position and
    its aspect follows the canvas, not the window.
  - **Three.js:** Calling `autoAddObject()`, `autoAddCamera()` or the other
    helpers again for the same object (hot reload, React strict mode) returns
    the existing sheet object. A key the helpers made earlier is reconfigured
    instead of throwing.
  - **Three.js:** Material props are listed under collapsible headings, with
    colours and surface settings first, and angles show in degrees. Saved values
    and paths are unchanged.
  - **Three.js:** Only values that changed are written to an object. Editing one
    prop no longer resets others that your app drives itself, such as a `uTime`
    uniform. If you relied on Backstage putting back a value your code had
    changed, set it yourself.
  - **Three.js:** A colour that starts above 1 now has a separate intensity. If
    you saved an override for such a colour, it is multiplied by that intensity,
    so check it.
  - **Three.js:** In orbit mode, clicking empty space keeps the selection.
    Escape clears it.
- Bug fixes
  - **Studio:** Studio opens when a sheet no longer declares the sequence
    variant it last showed. It used to fail, and `getProject()` threw.
  - **Studio:** Sheets created after Studio opens show the variant you last
    picked, not `default`.
  - **Studio:** A variant's value is kept when it equals the prop's default but
    not the `default` variant's value.
  - **Studio:** The unsaved changes dialog names the variant of keyframe
    changes, and lists the same prop in two variants as two changes. Long lists
    scroll inside the dialog.
  - **Studio:** Sequence shortcuts act on the sheet the sequencer shows.
  - **Studio:** Slow drags start reliably.
  - **Studio Lite:** Opening the remote editor window no longer throws.
  - **Core:** `declareOutlineNamespace()` no longer throws before the project is
    ready.
  - **Dev server:** Windows editor paths are recognised on every platform.
  - **Studio:** Layout, settings and other Studio changes made in a remote
    editor window are kept when it closes. The page behind it used to save its
    own over them.
  - **Studio:** The remote editor and the page show the same sequence variant,
    and the playhead follows it. The page used to stay on its own variant when
    you switched it in the editor.
  - **Studio:** Undoing or redoing a variant switch switches the page back too,
    not only Studio's panels.
  - **Studio:** Wheel and touch events over Studio no longer reach the page's
    own listeners, so smooth-scroll libraries don't scroll the page while you
    scroll a pane.
  - **Studio:** "Revert to saved value" in a sequence variant removes a value
    the variant never had saved. It stored a copy of the `default` variant's
    value, which then stopped following it.
  - **Studio:** Edits to an object that isn't overridden in the active sequence
    variant go to `default`, whose values it shows. They used to be stored in
    the variant, where nothing read them, so the value sprang back.
  - **Studio:** In a sequence variant, dragging, deleting or pasting several
    inherited keyframes at once works, and easing, tween name and graph editor
    changes to an overridden object no longer change `default`.
  - **Studio:** GSAP clips made in Studio were skipped by remote version merges,
    the unsaved changes dialog and agent previews, so their changes were
    dropped, unlisted or not carried over. They are now merged (one clip added
    on both sides stays one clip), listed and reverted, and carried over as one
    unit each.
  - **GSAP:** Tweens that animate the same target one after the other play
    correctly. A clip that hadn't started yet could overwrite the one that was
    playing.
  - **GSAP:** Clips of animations with `repeat` play every cycle instead of only
    the first, and `repeat: -1` no longer makes a clip billions of seconds long.
  - **GSAP:** A timeline made only of nested timelines shows its children.
  - **GSAP:** **Reset to original state** on a timeline's child also takes back
    the length it added to the clip, and children keep their names when they are
    moved past each other.
  - **Studio:** **Publish** writes the first state file of a project whose
    `getProject()` call has no `state`, instead of reporting nothing to publish,
    and asks before replacing a file the page didn't load. It also saves a
    change made only to a sequence's length or frame rate.
  - **Studio:** Closing the easing popover no longer applies a preset that was
    only hovered, and Escape works when it was opened from a right-click menu.
  - **Studio:** The arrow keys in the easing popover's presets no longer move
    the playhead too. Clearing a preset search, or typing a bezier after one, no
    longer applies the first preset.
  - **Studio:** A dialog opened from a popover shows above it.
  - **Studio:** Clip lengths show in % in page mode, not in seconds.
  - **Studio:** An extension pane that throws while opening or closing no longer
    takes down the whole Studio UI. It shows the error in the pane, with a
    button to reload it.
  - **Studio:** Hot-reloading an extension no longer leaves the pane's old
    content next to the new.
  - **Studio:** A state file changed by a git merge or by hand is no longer
    ignored, then overwritten by the next Publish. Studio compares its content
    as well as its revision, and asks which to keep if you have unsaved changes.
  - **Core:** An error thrown in an `onChange()` or `onValuesChange()` callback
    no longer stops the animation loop, or permanently silences the other
    callbacks due on that frame. The error is still thrown.
  - **Core:** Waking up right after going idle no longer starts a second
    `requestAnimationFrame` loop.
  - **Core:** Sequenced sheet props keep their values when the sequence variant
    changes. They fell back to their static values.
  - **Core:** Without Studio, `transient`, `static` and `persist: false` props
    no longer change the `config.state` object you pass to `getProject()`, so it
    can be frozen.
  - **Dataverse:** `Atom`s release their internal records for paths that are no
    longer observed. A prism can use several `prism.source()`s, and unsubscribes
    from the ones it stops using.
  - **React:** `@unseenco/backstage/react` no longer imports `queue-microtask`,
    which wasn't a declared dependency, so it could fail to resolve with pnpm.
  - **Three.js:** Material props respect `exclude` and `include` for every prop,
    including `side`, `blending`, `transparent`, the depth and colour write
    flags, `alphaTest` and `wireframe`. Changing `side`, `transparent` or
    `blending` takes effect, and negative `displacementBias`,
    `displacementScale` and `bumpScale` are kept.
  - **Three.js:** Textures put in an empty `map` or `emissiveMap` slot get the
    right colour space, an `envMap` is mapped as equirectangular, and replacing
    a texture keeps its UV `channel` and `mapping`.
  - **Three.js:** Two meshes that share a material no longer lose the first
    mesh's `uniforms` and `exclude`. Registering a mesh twice no longer treats
    its own material as shared, and calling `autoAddMaterial()` after
    `autoAddObject()` no longer leaves two objects driving the material.
  - **Three.js:** Transforms apply to objects with `matrixAutoUpdate = false`.
  - **Three.js:** Orbit mode picks only visible objects, picks lines and points
    within a few pixels instead of one world unit, and a click on the gizmo, a
    right click or a drag that began elsewhere no longer changes the selection.
    Moving an object with the gizmo only writes the values you moved, so it
    doesn't add keyframes to rotation and scale.
  - **Three.js:** The scene lines helper no longer copies grids, axes,
    skeletons, box helpers and light helpers. Objects under
    `userData.backstageIgnore = true` are skipped too.
  - **Three.js:** `switchScene()` with an index out of range does nothing
    instead of throwing. The devtools work with three.js before r169, which has
    no `TransformControls.getHelper()`.
  - **Three.js:** Registering many objects no longer re-walks every scene for
    each one, and the helpers detect objects by flags, not `instanceof`, so a
    project with two copies of three still works.

## 0.8.1-dev.0

- Repo
  - **Release:** Published from GitHub Actions with npm trusted publishing.

## 0.8.0

- New features
  - **Studio:** Complete UI Refresh.
  - **Dev server:** New `@unseenco/backstage/dev-server` (AGPL-3.0, dev only)
    saves Studio state straight into your project's files. Run
    `npx backstage dev`, add `backstageDevServer()` from
    `@unseenco/backstage/dev-server/vite`, or mount the handler in your own
    server. Studio gets a **Publish** button, asks before overwriting files
    changed on disk, keeps backups, and can open state files in your editor.
    State files have a JSON Schema and `backstage validate`. Studio still works
    without it (`studio.initialize({devServer: false})`).
  - **Studio:** Unsaved changes dialog, opened from the toolbar's unsaved count:
    see every changed prop against the saved state file and revert changes one
    by one or in bulk.
  - **Studio:** Remote versions. Reviewers on a deployed site save named
    versions; in dev you can preview them and three-way merge them into local
    state. Uses a hosted endpoint by default; new
    `studio.initialize({remoteVersions})` option and `httpVersionsProvider`.
  - **Versions server:** New AGPL-3.0 server (Node or Cloudflare Worker) that
    stores remote versions. In the repo, not published yet.
  - **Studio:** Keyboard shortcuts for frame and keyframe stepping (Shift+arrows
    jump between keyframes) and for toggling panes.
  - **Studio:** Copy all values from one object and paste them onto others.
  - **Studio:** Outline sorts alphabetically, with fuzzy search, an
    `outlineOrder` priority option and
    `studio.initialize({collapseOutlineFolders})`.
  - **Coding agents:** The package ships version-matched docs and an `AGENTS.md`
    in `dist/docs`, workflow skills, and a `backstage agents` command; the docs
    site publishes `llms.txt` / `llms-full.txt`.
  - **Three.js:** TSL uniform nodes are driven without a shim
    (`autoAddUniforms`, `uniforms` on `autoAddObject` / `autoAddMaterial`), plus
    `detachAutoAdded()`.
- Performance
  - **Studio:** Large sequences stay responsive (virtualised rows, playhead
    outside React); hidden Studio unmounts its UI; smaller bundle.
  - **GSAP:** One playhead sync per sheet with cheaper per-frame updates.
- Bug fixes
  - **Stability:** Leak and lifecycle fixes across core, GSAP and Three.js
    (detach / unload clean up properly), and shared runtime state works across
    separate bundles.
  - **Studio:** Migrates old Theatre.js local storage to Backstage keys.
  - **Types:** Published declarations resolve against the package's exports.
- API / behaviour
  - **Studio:** Studio now bundles React 19 (host apps keep their own React).
    **Breaking:** toolbar flyout `label` must be a string.
  - **Studio / core (breaking, no aliases):** Experimental APIs promoted to
    stable names (`studio.__experimental` is gone; `sequence.getGsapClips()`,
    `sequence.getKeyframes()`, etc.).
  - **Remote editor:** URL hash is now `#backstage-editor` (`#editor` still
    works).
  - **Core / GSAP:** New `sheetObject.onDetach()`, `unregisterGsapAnimation()`
    and `unregisterGsapScrollTrigger()`.

## 0.7.6

- Bug fixes
  - **Studio:** **Keyframe diamond** prev/next chevrons on hover sit at the
    edges of the chip again (details panel and sequencer left column) instead of
    overlapping the diamond.
  - **Studio:** **Graph editor** ease curves line up with keyframe positions
    when panning the timeline; the horizontal scroll region is no longer
    double-inset under the sequencer left column.

## 0.7.5

- New features
  - **Studio:** **Ranged number sliders** in the details panel keep the value
    readout beside the handle when scrubbing near the maximum (`ResizeObserver`
    layout measurement with ref caching for smooth drags).
- Bug fixes
  - **Playground:** **Studio** loads again in production **`vite preview`**
    builds — the home page no longer glob-imports demo HTML (so Vite emits
    script tags on each MPA entry), preview base path and Windows entry paths
    are fixed, and **`build:dist`** / **`preview`** scripts bundle from package
    **`dist/`** when testing consumer builds.
- Performance
  - **Studio:** Scrubbing keyframe and prop values in the **details** panel
    triggers less **sequencer** work — narrower tree invalidation, less layout
    thrash on keyframe updates, and dope-sheet chrome that does not depend on
    animated values is skipped during reconciliation.

## 0.7.4

- Bug fixes
  - **Lite bundles:** `@unseenco/backstage/core-lite` and `studio-lite` ship
    source maps that match the published `index.*` filenames, so tools like Vite
    no longer warn about missing `index-lite.*.map` files.

## 0.7.3

- Bug fixes
  - **Studio:** **Object namespace** and other non–sheet-object sequencer rows
    no longer stay emphasized when an unrelated object is selected in the
    outline; aggregate bars follow descendant selection.
  - **Studio:** Sequencer left **hierarchy guides** — parent vertical lines span
    the full expanded group; the last leaf prop in each list ends with an
    L-shaped corner instead of a line continuing below it.
  - **Studio:** GSAP **DOM element highlight** overlay sits below the Studio UI
    shell so it no longer draws on top of panels and controls.

## 0.7.2

- New features
  - **Studio:** Sequencer **outline-driven track emphasis** — tracks for
    selected sheet objects stay full color; others deemphasize via CSS variables
    (no filter). Selecting the **sheet** or **project** in the outline mutes all
    object tracks. The top-level **sheet** row is omitted unless sheet props
    have sequenced content; child rows align flush when it is hidden.
  - **Studio:** **Multi-object keyframe marquee** — shift+drag selects keyframes
    across objects; each affected object is highlighted in the sequencer left
    column and outline. Clearing the marquee (shift+click empty space or an
    empty box) deselects keyframes and restores **sheet** selection in the
    outline so the sequencer stays visible.
  - **Studio:** **Edge auto-scroll** during shift+drag marquee when the pointer
    nears the horizontal or vertical edge of the dope sheet (timeline pan +
    vertical list scroll).
  - **Studio:** **ScrollTrigger** bars in the sequencer are clickable (select
    the object in the outline) with a pointer cursor on hover.
- Bug fixes
  - **Studio:** Shift+drag marquee selection works on connector and clip hit
    targets again (those drags defer while Shift is held; marquee hit-testing
    walks tree rows when the sheet row is not rendered).
  - **Studio:** Keyframe **connector** lines stay accent blue when emphasized or
    selected instead of turning gold.
  - **Studio:** Left sequencer labels use correct indent when the sheet row is
    hidden.

## 0.7.0

- Breaking changes
  - **Branding and public API:** User-facing product name is **Backstage.js**
    (replacing Theatre.js in docs, Studio UI, and package metadata). Exported
    **TypeScript symbols** use the `Backstage`* prefix instead of `Theatre*`
  - **npm install surface:** Releases publish a **single tarball**
    `@unseenco/backstage` (`packages/backstage`) with subpath `exports` for
    every consumer entry (core, studio, lite, dataverse, react, threejs, gsap,
    browser-bundles). The separate npm packages `@unseenco/theatre-core`,
    `@unseenco/theatre-core-lite`, `@unseenco/theatre-studio`,
    `@unseenco/theatre-studio-lite`, `@unseenco/theatre-dataverse`,
    `@unseenco/theatre-react`, `@unseenco/theatre-threejs`,
    `@unseenco/theatre-gsap`, and `@unseenco/theatre-browser-bundles` are
    superseded — update `package.json` and imports as below. Internal Yarn
    workspaces remain private build units (`@unseenco/backstage-core`,
    `@unseenco/backstage-studio`, …) assembled into the unified publish
    artifact; `@unseenco/theatre-shared` is renamed internally to
    `@unseenco/backstage-shared` (not a public export).
  - **Import migration (0.6.x → 0.7.0):**

    | Former npm package                  | Import from                                                                             |
    | ----------------------------------- | --------------------------------------------------------------------------------------- |
    | `@unseenco/theatre-core`            | `@unseenco/backstage`                                                                   |
    | `@unseenco/theatre-core-lite`       | `@unseenco/backstage/core-lite`                                                         |
    | `@unseenco/theatre-studio`          | `@unseenco/backstage/studio`                                                            |
    | `@unseenco/theatre-studio-lite`     | `@unseenco/backstage/studio-lite`                                                       |
    | `@unseenco/theatre-dataverse`       | `@unseenco/backstage/dataverse`                                                         |
    | `@unseenco/theatre-react`           | `@unseenco/backstage/react`                                                             |
    | `@unseenco/theatre-threejs`         | `@unseenco/backstage/threejs` (extension still `@unseenco/backstage/threejs/extension`) |
    | `@unseenco/theatre-gsap`            | `@unseenco/backstage/gsap`                                                              |
    | `@unseenco/theatre-browser-bundles` | `@unseenco/backstage/browser-bundles/*`                                                 |

  - **Monorepo layout:** Source tree root `theatre/` **→** `backstage/` (core,
    studio, shared, core-lite, studio-lite). Docs guide
    `docs/guide/theatre-lite/` →
    **[Backstage Lite](https://backstage.unseen.co/docs/guide/lite/)**.
    Playground demos `/shared/theatre-lite/` and `/shared/theatre-lite-three/` →
    `[/shared/backstage-lite/](./packages/playground/src/shared/backstage-lite/)`
    and
    `[/shared/backstage-lite-three/](./packages/playground/src/shared/backstage-lite-three/)`.
    Compat fixture `vite-theatre-full-stack` → `vite-backstage-full-stack`.
    `tsconfig.base.json` drops legacy `@unseenco/theatre-`* path aliases — use
    `@unseenco/backstage` and `@unseenco/backstage/*` only. Root
    `yarn workspace theatre …` becomes `yarn workspace backstage …`; bundle-size
    debug env `BACKSTAGE_LITE_LOG_BUNDLE_SIZES=1` (was
    `THEATRE_LITE_LOG_BUNDLE_SIZES`). Release guard env
    `BACKSTAGE_IS_PUBLISHING` (was `THEATRE_IS_PUBLISHING`).
- New features
  - **Unified package:** `packages/backstage` **assemble** step copies built
    `dist/` from internal workspaces into one `@unseenco/backstage` package so
    consumers depend on one version line while still importing subpaths
    (`@unseenco/backstage/studio`, `/gsap`, `/threejs/extension`, etc.). Compat
    tests and Verdaccio publish flow install that single tarball.
- Docs
  - **Site and repo metadata:** GitHub URLs point to `craftedbygc/backstage`;
    package author is **Unseen Studio** with **TheaterJS Oy** listed as
    contributor. User-facing doc and package links use
    **[https://backstage.unseen.co](https://backstage.unseen.co)** (including
    former `unseen-theatre.netlify.app` references). VitePress repo link
    updated; README titles **Backstage.js**.
- Maintenance
  - **Tooling:** **api-documenter** post-processing wraps parameter-table types
    that contain angle brackets so VitePress can parse generated API markdown.
    Release CLI `yarn cli publish --from <package>` resumes a failed npm
    publish; lite packages included in version-bump paths. Playground header and
    Studio empty states show **Backstage.js** branding.

## 0.6.0

- New features
  - **Theatre Lite:** New published packages `@unseenco/backstage/core-lite`
    (Apache-2.0 production runtime) and `@unseenco/backstage/studio-lite`
    (AGPL-3.0 dev editor). Same project ids, object keys, prop schemas, and
    `OnDiskState` JSON shape as full Theatre; lite state is a valid subset.
    Author **static overrides** and **sheet-level variants**
    (`declareSequenceVariants` / `setActiveSequenceVariant`); export/import
    project JSON from the outline toolbar (`createContentOfSaveFile`). Upgrade
    to `@unseenco/backstage` / `@unseenco/backstage/studio` without rewriting
    addresses or static layers
    ([guide](https://backstage.unseen.co/docs/guide/lite/upgrading)).
  - **Core-lite:** `sheet.sequence` is an inert stub (`position` 0, `play()`
    no-op). Sequence interpolation, playback controllers, GSAP bridge, and
    scroll/page-mode drivers are **excluded from the lite import graph**
    (`CoreBundleLite`, build-time stubs), not merely gated at runtime.
  - **Studio-lite:** Outline, details, transactions, extensions, and variant
    folders—no Sequence Editor, keyframes, or **Sequence this prop**. Full
    Studio can dogfood the same UI via `studio.initialize({ mode: 'lite' })`;
    `@unseenco/backstage/studio-lite` always runs in lite mode.
  - **Three.js (**`@unseenco/backstage/threejs`**):** Optional peer entries for
    `@unseenco/backstage/core-lite` and `@unseenco/backstage/studio-lite` (use
    one core + one studio per app; do not mix lite and full in the same bundle).
    Runtime helpers (`autoAddObject`, etc.) and `/extension` work with either
    stack.
  - **Playground:**
    `[/shared/theatre-lite/](./packages/playground/src/shared/theatre-lite/)`
    (DOM static + variants),
    `[/shared/theatre-lite-three/](./packages/playground/src/shared/theatre-lite-three/)`
    (Three.js + studio-lite extension).
  - **Tooling:** `yarn workspace theatre build:js` emits lite
    `dist/index-lite.`* artifacts; release CLI bumps `theatre/core-lite` and
    `theatre/studio-lite`. Set `THEATRE_LITE_LOG_BUNDLE_SIZES=1` to print full
    vs lite esbuild sizes.
- Breaking changes
  - **None** for existing `@unseenco/backstage` / `@unseenco/backstage/studio`
    consumers. Theatre Lite adds new packages only; full Theatre behavior is
    unchanged.
- Docs
  - **Guide:** [Theatre Lite](https://backstage.unseen.co/docs/guide/lite/) —
    overview,
    [choosing lite or full](https://backstage.unseen.co/docs/guide/lite/#choosing-lite-or-full),
    [getting started](https://backstage.unseen.co/docs/guide/lite/setup),
    [variants](https://backstage.unseen.co/docs/guide/studio/variants),
    [Three.js](https://backstage.unseen.co/docs/guide/lite/three-js),
    [upgrading to full](https://backstage.unseen.co/docs/guide/lite/upgrading).
    Package READMEs under `theatre/core-lite/` and `theatre/studio-lite/`
    include API quick reference and bundle-size tables.
- Maintenance
  - **Bundle size (esbuild, dataverse external; reproduce after**
    `yarn workspace theatre build:js`**):** `@unseenco/backstage/core-lite` ~243
    KiB unminified / **~107 KiB minified** vs full core ~318 / ~139 KiB (**~24%
    / ~23% smaller**). `@unseenco/backstage/studio-lite` ~1602 KiB unminified /
    **~744 KiB minified** (published `dist`) vs full studio ~2150 / ~960 KiB
    (**~23% smaller, ~216 KiB minified**).

## 0.5.0

- New features
  - **Core:** **Sheet page mode** —
    `project.sheet(id, { sequenceMode: 'page' })` maps document scroll to a
    0–100% sequencer (length 100, 10 sub-units per unit).
    `sheet.setSequenceMode('page' | 'time')`, one-way scroll drivers, and Studio
    playhead scrubbing syncs page scroll. Page mode is not persisted in exported
    JSON — pass sheet options on each load without Studio.
  - **Core:** Page-scroll wiring without GSAP — `configureTheatrePageScroll()`,
    `attachTheatrePageScroll(sheet, { driver? })`, `ISheetOptions.scrollDriver`,
    and optional `@unseenco/backstage/lenis` (`createLenisScrollDriver`).
    **Horizontal** page scroll via `axis: 'horizontal'`, native `scrollX`,
    element horizontal drivers, and matching ScrollTrigger defaults.
  - **Core / GSAP:** `project.sheet(id, { gsap: true })` attaches the GSAP
    sequence bridge from sheet options; keyframes and GSAP clips clamp at
    sequence bounds.
  - **GSAP (**`@unseenco/backstage/gsap`**):** **ScrollTrigger** registration
    (`registerGsapScrollTrigger`, `registerAllGsapScrollTriggers`) with
    read-only sequencer bars in page mode (vertical and horizontal),
    `bindGsapScrollTriggerPlugin`, and duplicate-instance warnings.
    `bindGsapTickerToRafDriver()` plus a one-time console warning when GSAP
    registration runs without the GSAP ticker driving Theatre's `rafDriver`
    (`configureTheatreGsap({ suppressGsapTickerRafWarning })`).
    `configureTheatreGsap({ pageScroll })` syncs scroll context and
    ScrollTrigger defaults.
  - **Studio:** Page-mode sequencer UI — percent formatter, locked length;
    loop/play disabled where appropriate. **TW / TL / ST** badges in outline and
    sequencer lists; enhanced **GsapKindBadge** SVG styling.
  - **Studio:** Read-only **GSAP details panel** — live
    tween/timeline/ScrollTrigger introspection (`vars`, target pills, child
    grouping); DOM target highlight on pill and sequencer-row hover (off-screen
    edge arrows when the target is outside the viewport).
  - **Studio:** Parent aggregate compound tracks render as draggable
    theatre-accent **span bars** (move all child keyframes; edge handles scale
    timing proportionally). Sheet props no longer appear as a separate **Sheet**
    row in the sequencer tree.
  - **Studio / Remote editor:** Debounced historic-state sync between main and
    remote editor windows; GSAP **element hover** highlights sync to the main
    preview; DOM highlight overlay renders outside the hidden Studio shell when
    the main UI is concealed during remote editing.
  - **Playground:**
    `[/shared/gsap-page-mode/](./packages/playground/src/shared/gsap-page-mode/)`,
    `[/shared/gsap-page-mode-horizontal/](./packages/playground/src/shared/gsap-page-mode-horizontal/)`,
    `[/shared/gsap-page-mode-lenis/](./packages/playground/src/shared/gsap-page-mode-lenis/)`;
    updated
    `[/shared/gsap-time-mode/](./packages/playground/src/shared/gsap-time-mode/)`.
- Bug fixes
  - **Studio:** Docked sequence pane — track column anchoring, symmetric
    scaled-space padding, prop-row clipping, bottom scroll slack, and docked
    `body` positioning so page overflow scrolls correctly.
  - **Studio:** Default sequencer zoom is fully zoomed out on first load when no
    persisted `clippedSpaceRange` exists (`defaultClippedSpaceRange()`).
  - **Studio:** Page-mode transport (jump start/end, step prev/next) syncs page
    scroll via the sheet `ScrollDriver` (manual playhead scrub already did).
  - **Studio / Remote editor:** Page-mode placeholder, ScrollTrigger layout,
    scroll sync, and playground GSAP registration in the remote editor shell.
  - **Shared:** Remote DOM highlight uses a package import path
    (`@unseenco/backstage-shared/gsap/domElementHighlightTarget`) for lint and
    bundler resolution.
- Docs
  - **Guide:**
    [Sheet sequence modes](https://backstage.unseen.co/docs/guide/build/scroll)
    (page mode, scroll drivers, Lenis).
    [GSAP extension](https://backstage.unseen.co/docs/guide/integrations/gsap)
    expanded for page mode and ScrollTrigger workflow.
  - **Links:** User-facing `theatrejs.com` / `docs.theatrejs.com` URLs point to
    **[https://backstage.unseen.co](https://backstage.unseen.co)** (`/docs/` for
    guides and API; site root for former homepage links) across Studio UI, core
    JSDoc, READMEs, and package metadata.

## 0.4.3

- Bug fixes
  - **GSAP / Core:** `attachGsapSequenceBridge()` is implemented in
    `@unseenco/backstage` (still exported from `@unseenco/backstage/gsap`) so
    sequence playhead sync uses the same dataverse instance as Theatre pointers
    — fixes `pointerToPrism` / `PointerToPrismProvider` errors in Vite/Nuxt apps
    without consumer-side dependency deduping.
  - **Three.js package:** Material color props are quantized before hex display
    in Studio so swatches match authored values more accurately.
- Maintenance
  - **Compatibility tests:** New **Vite full-stack** fixture
    (`vite-theatre-full-stack`) runs `vite optimize` against published
    `@unseenco/backstage`, `@unseenco/backstage/studio`,
    `@unseenco/backstage/gsap`, and `@unseenco/backstage/threejs/extension`
    (including `attachGsapSequenceBridge` at runtime).
  - **GSAP / Core publish graph:** `@unseenco/backstage/gsap` build keeps
    `@unseenco/`* external; core declares `@unseenco/backstage/dataverse` for
    bundled graph consistency.

## 0.4.0

- New features
  - **GSAP (**`@unseenco/backstage/gsap`**):** Sequence **time-mode** bridge for
    GSAP tweens and timelines (v1). `configureTheatreGsap()`,
    `registerGsapAnimation()`, and `attachGsapSequenceBridge()` register paused
    animations on sheet proxy objects under a configurable outline namespace
    (default `GSAP / …`), drive `progress` from the sequence playhead, and
    expose clip layout via `sheet.sequence.__experimental_getGsapClips()`.
    Optional `onRebuildTimeline` for timelines whose child spans are edited
    natively in Studio.
  - **Studio (GSAP):** Built-in GSAP authoring — no separate `studio.extend()`
    package entry. Outline and detail-panel actions **Add to sequence at
    playhead** / **Remove from sequence**; **GsapClipTrack** rows in the
    sequence editor with nested child rows for GSAP timeline children
    (drag/resize, baseline timing, **Reset to original state** when timing
    diverges). Outline labels with `/` nest in the sequence tree like other
    namespaces. One clip per registered animation (toggle add/remove).
  - **Core:** `GsapClipTrack` sequence track type and editors for
    add/update/remove GSAP clips and child timing.
  - **Playground:**
    `[/shared/gsap-time-mode/](./packages/playground/src/shared/gsap-time-mode/)`
    — DOM demo with GSAP ticker as master clock (`createRafDriver` +
    `setCoreRafDriver`), nested `UI / …` labels, and rebuildable timeline
    choreo.
  - **Three.js Package:** Multi-scene toolbar flyout shows the global
    unsaved-state dot on the trigger and per-scene dots when registered objects
    in that scene diverge from the JSON state passed to `getProject()`
    (`sceneSavedStateDivergence` helpers).
  - **Studio:** Outline object rows use a neutral square list icon; objects that
    diverge from saved project JSON show an orange **unsaved** dot on the row
    corner (replaces the filled/hollow dirty circle on the icon).
- Bug fixes
  - **Studio:** Keyframe diamond popover — full-width rows, hierarchy labels,
    aligned number/boolean/dropdown chips, full-bleed slider track in the
    popover, reliable anchor positioning when layout bounds are missing, and
    improved dismiss (outside click / shadow DOM, single open popover).
  - **Core / Studio:** Partial sheet records without `staticOverrides.byObject`
    no longer crash asset setup or transient-prop stripping (e.g. devtools
    baseline JSON before objects attach).
  - **Playground:** Three.js devtools demo loads baseline
    `theatre-project-state.json` into `getProject()` so unsaved indicators
    compare against saved state.
- Docs
  - **Guide:**
    [GSAP extension](https://backstage.unseen.co/docs/guide/integrations/gsap)
    under Extensions; cross-links from concepts, extension overview, and Studio
    manual.
  - **API reference:** `@unseenco/backstage/gsap` included in
    `yarn workspace @unseenco/theatre-docs run generate:api` and VitePress
    sidebar (`/docs/api/theatre-gsap`).

## 0.3.0

- Maintenance
  - **CI / tooling:** GitHub Actions on **Node 22** with **actions v4**; new
    **Documentation site** job (`yarn docs:build`). Netlify build uses Node 22.
  - **Docs:** In-repo **VitePress** site (`docs/`) with unified
    `yarn build:site` deploy (`/docs/` + `/playground/`). Package API reference
    generated via api-extractor + api-documenter (including **dataverse**
    through `docs/scripts/generate-api-reference.mjs`). Removed committed
    TypeDoc output under `packages/dataverse/api/`.
  - **Compatibility tests:** Verdaccio publish flow includes **threejs**;
    primary fixture is **Vite + React 18** (`vite-react18`) with isolated
    `npm install` + production build. Raised Verdaccio `max_body_size` for large
    studio tarballs.
  - **Tooling:** TypeScript **5.3.3**, esbuild **0.25**; monorepo version
    alignment and release CLI publish path updates. Removed **lerna.json**
    (versions managed via release CLI).
  - **Examples:** `examples/basic-dom` migrated from Parcel to **Vite** (drops
    native **deasync** dependency that failed on Windows/modern Node).
  - **DX:** `AGENTS.md` / `CONTRIBUTING.md` refreshed; repository URL sweep to
    `craftedbygc/theatre`; husky pre-commit is **lint-staged** only (dataverse
    TypeDoc no longer regenerated on every commit).
  - **Removed:** `examples/dom-cra`, `packages/dataverse-experiments`,
    playground **Playwright** e2e / visual regression tests and related CI job
    (to be reintroduced when Studio UI stabilizes).
  - **Cleanup:** Playwright browser install removed from default CI install
    action; optional composite input removed with the visual-regression job.

## 0.2.3

- Bug fixes
  - Three.js Package:
    - Published `@unseenco/backstage/threejs` runtime bundle no longer imports
      `@unseenco/backstage/propTypes` or `@unseenco/backstage-shared` subpaths,
      fixing Vite/Nuxt dependency resolution in consumer apps.

## 0.2.2

- New features
  - Core:
    - `sheet.props(config)` — sheet-level parameters (hidden carrier object, not
      listed in `sheet.getObjects()`). Supports `{reconfigure: true}`,
      `transient`, and `static` like `sheet.object()`. The reserved sheet-props
      key cannot be used with `sheet.object()`.
  - Studio:
    - Outline toolbar button shows an orange warning badge when the project has
      diverged from the JSON state passed to `getProject()`; tooltip points
      users to dirty indicators on outline rows.
    - Sheet-level props editing in the details pane (sheet selected with no
      object), dope-sheet tree, and outline; prop labels use a dedicated
      sheet-props namespace.
  - Three.js Package:
    - `autoAddObject()` accepts `transient` and `static` prop paths (dot or
      array notation), merged with `configureTheatreThreejs()` defaults
      alongside existing `exclude` / `include` categories.
- Bug fixes
  - Playground:
    - Netlify static deploy of the three-basic-vanilla-devtools demo bundles
      `noise.jpg` via a Vite `?url` import so the texture resolves on static
      hosting.

## 0.2.1

- New features
  - Studio:
    - Customizable accent color via `studio.initialize({accentHex})`. Sequencer
      snap crosshair uses the derived accent.
    - `showPropsOf` fieldsets hide the linked object's root compound row;
      clicking the fieldset title opens that source object in the details pane.
    - Image prop chips match color inputs — rounded-rect preview, trash left of
      the swatch, click anywhere on the chip to pick a file; empty chips use a
      square checkerboard.
  - Three.js Package:
    - Unit-interval material scalars (`opacity`, `roughness`, `metalness`,
      `transmission`, and similar 0–1 factors) now use a 0–1 Studio range
      instead of 0–Infinity.
- Bug fixes
  - Studio:
    - Select menus stay attached to their trigger while the details pane scrolls
      (listen on overflow ancestors inside the shadow root rather than
      `window`).

## 0.2.0

- New features
  - Studio:
    - UI revamp — shared design tokens and restyled details-pane controls
      (number chips/sliders, toggles, strings, selects, color fields), opaque
      panes without blur/shadows, bordered surfaces, and keyframe edit popovers
      that match the chip chrome. Collapsed vector compounds show compact
      labeled mini-chips; accent colors derive from a single hex token.
    - Custom tween names on sequencer connector bars (Name / Edit / Clear via
      context menu); labels persist in project state and show in-bar with
      ellipsis + hover tooltip.
    - Outline sheet objects use a dirty-state circle instead of the Package icon
      — hollow when matching loaded JSON state, filled when any static override
      or sequence track has diverged.
    - Details pane prop context menu: "Revert to saved value" (and "Revert all
      to saved value" for compounds) when a prop has diverged from the JSON
      state passed to `getProject()`.
    - Touch support for drag interactions (`useDrag` via Pointer Events),
      including number-input scrubbing on touch devices.
  - Core:
    - Configurable number precision — project-level `numberPrecision` on
      `getProject()` (default 3 decimal places) and per-prop override via
      `types.number(default, {precision})`. Studio number inputs round and
      format using the resolved precision.
- Bug fixes
  - Studio:
    - Color picker no longer closes when releasing the mouse after dragging in
      the saturation panel.
    - Dope-sheet keyframe snap works again after pointer-capture changes in drag
      handling.
    - Touch number-input drag no longer cancels mid-gesture.

## 0.1.18

- New features
  - Studio:
    - Sequencer playback controls strip — play/pause, jump to start/end, step
      prev/next, loop toggle, close, and zoom slider are now always visible
      above the dope-sheet. Playhead scrubbing via click/drag on the top strip.
      Loop state persists across sessions (ahistoric store flag).
    - Spacebar shortcut wired to a shared `toggleSequencePlayback` helper so
      loop state applies to both keyboard and UI controls.
  - Studio (details pane):
    - Prop hover labels in the details pane now include the parent object name
      for easier identification in multi-object projects.
    - Clicking a nested sequencer prop row opens the object's details pane
      automatically.
- Bug fixes
  - Studio:
    - Ctrl+Z undo is no longer blocked when a checkbox input remains focused
      after being toggled.
    - Keyframe snap crosshair is no longer missing in built/npm studio packages
      (SVG `data:` URL is now quoted so esbuild inlines it correctly); snap
      marker resized for improved readability.
  - Playground:
    - Netlify deploy previews now trigger correctly for monorepo changes outside
      the playground package.
- Maintenance
  - Playground: DOM demo with JSON file–backed saved state; prop divergence
    indicator compares against last disk-persisted state rather than
    `localStorage`. Outer diamond visible when a prop diverges from saved state;
    unified SVG diamond indicators across sequenced and saved-state prop rows.

## 0.1.17

- New features
  - Core:
    - `ISheetObject.addProps(config)` — add new top-level props to an existing
      sheet object without re-specifying the full config via
      `sheet.object(..., {reconfigure: true})`. Existing props and their
      historic statics/tracks are preserved.
    - Exported project state omits static overrides that match each prop's
      default value (set/undo back to default no longer bloats persisted JSON).
  - Studio:
    - Studio preferences and project animation data now persist under separate
      localStorage keys (`{prefix}.studio` and `{prefix}.project`), with
      migration from the legacy combined key.
    - `studio.clearStudioState()` and `studio.clearProjectState()` clear each
      store independently; the toolbar uses a single flyout menu with separate
      clear options.
- Bug fixes
  - Studio:
    - Ease selector popover opens at the click position instead of centering on
      long keyframe connector lines.
    - Toolbar flyout menu SVG icons no longer render smaller than other toolbar
      buttons; dock toggle icon redesigned (default shape switches to
      overlapping windows when docked).
  - Three.js Package:
    - `buildExtension()` renderer parameter now accepts `WebGPURenderer` (via
      `ThreejsRenderer`); `studio` accepts real `IStudio` instances without type
      errors.
- Maintenance
  - Playground: Netlify config for per-PR deploy previews; custom RAF driver
    wired in the three devtools demo.

## 0.1.16

- Bug fixes
  - Core / Studio:
    - Published TypeScript declarations now include the public API (`types`,
      `getProject`, `createRafDriver`, `setCoreRafDriver`, `IRafDriver`, and
      other core exports). Windows builds previously treated local `.d.ts` paths
      as externals, so npm shipped a stub `index.d.ts` that re-exported files
      that are not in the package.

## 0.1.15

- New features
  - Three.js Package:
    - Multi-scene setups now hide sheets that only have registered objects in
      inactive scenes from the Studio outline (re-runs on scene switch and
      object registry changes).
- Bug fixes
  - Three.js Package:
    - Selecting an empty `Object3D` in orbit mode now shows a minimum-size
      yellow `BoxHelper` (previously invisible because the object has no
      dimensions).

## 0.1.14

- Bug fixes
  - Three.js Package:
    - Texture / image props from `autoAddObject` / `autoAddMaterial` only reload
      when the image asset id actually changes, so editing other material props
      no longer re-fetches (and 404s) the existing map.
    - Preloaded textures now register their original image URL as the Theatre
      image prop default; `getAssetUrl` passes direct URLs through so the
      details-pane preview loads the real texture instead of a basename under
      the asset `baseUrl`.

## 0.1.13

- Bug fixes
  - Three.js Package:
    - `autoAddObject` / `autoAddMaterial` no longer throw when shader number
      uniforms omit a `gui` options object (`opts.range` was being passed as
      `undefined` into `types.number()`).

## 0.1.12

- New features
  - Three.js Package:
    - `buildExtension()` now exposes `switchScene(nameOrIndex)` and
      `getActiveSceneName()` so apps can drive scene changes outside the toolbar
      flyout (same persist / side effects / `onSceneSwitch` path as the flyout).

## 0.1.11

- New features
  - `showPropsOf` — embed another sheet object's props in an object's Studio
    details pane (UI-only; edits and sequencing still target the source object).
    - `sheet.object(key, props, { showPropsOf: [other] })` or retroactive
      `object.showPropsOf([other])` / `object.getShowPropsOf()`
    - Linked props render in fieldset sections titled with the source object key
    - Playground demo:
      `[packages/playground/src/shared/show-props-of](./packages/playground/src/shared/show-props-of)`
      (`/shared/show-props-of/`)
  - `object.reconfigure(config, opts?)` — replace an object's prop config after
    creation; historic statics/tracks for removed props are stripped
  - Three.js Package:
    - `autoAddMaterial()` — register a Three.js `Material` on a sheet (material
      props only; no transforms / selection registry)
    - **Shared-material auto-split** — when a second `autoAddObject` uses the
      same `Material` instance, material props are moved to a dedicated object
      under `Shared Materials / <name>`, both meshes link via `showPropsOf`, and
      the first mesh stops applying material locally. Unnamed materials warn and
      fall back to a UUID-based key; pass `trackMaterial: false` to opt out, or
      call `autoAddMaterial` first to own the material object
    - Devtools playground: InstancedMesh sphere grid and shared-material meshes
      exercising auto-split (`/shared/three-basic-vanilla-devtools/`)

## 0.1.10

- New features
  - **List / unload sheets and objects** — runtime APIs to enumerate and tear
    down loaded sheets/objects without clearing persisted project state.
    Re-calling `project.sheet()` / `sheet.object()` recreates instances that
    pick up existing overrides and sequence data.
    - `project.getSheets()` / `sheet.getObjects()` — list currently loaded
      instances
    - `sheet.unload()` — detach all objects, pause sequences, remove the sheet
      instance
    - `project.unloadSheet(sheetId, instanceId?)` — unload one sheet (all
      instances if `instanceId` is omitted)
    - `project.unloadSheets()` — unload every loaded sheet
    - Existing `sheet.detachObject(key)` remains for per-object detach after
      listing
  - Playground demo:
    `[packages/playground/src/shared/unload-sheets](./packages/playground/src/shared/unload-sheets)`
    (`/shared/unload-sheets/`)
- Bug fixes
  - Three.js Package:
    - Fixed orbit-mode selection sync when using the split runtime /
      `/extension` entries: `autoAddObject` and `buildExtension` again share the
      same Object3D ↔ sheet-object registry (outline BoxHelper and viewport
      click-to-select).

## 0.1.9

- New features
  - Three.js Package:
    - `buildExtension()` accepts optional `onSceneSwitch` / `onOrbitModeSwitch`
      config callbacks, registered before persisted state restore so apps can
      react to the load-time orbit/scene value. Returned `onSceneSwitch()` /
      `onOrbitModeSwitch()` methods still support late subscribers for
      subsequent changes.
- Bug fixes
  - Three.js Package:
    - `dispose()` now detaches extension sheet objects from the Studio project
      so they do not linger after teardown.

## 0.1.8

- Bug fixes
  - Three.js Package:
    - Importing runtime helpers (`autoAddObject`, `autoAddCamera`,
      `configureTheatreThreejs`, …) from `@unseenco/backstage/threejs` no longer
      loads `@unseenco/backstage/studio`. `buildExtension()` moved to
      `@unseenco/backstage/threejs/extension` (breaking for anyone importing it
      from the package root). Studio is now an optional peer dependency.

## 0.1.7

- New features
  - Three.js Package:
    - `buildExtension()` now exposes `isOrbitMode()` and
      `onOrbitModeSwitch(callback)` so apps can react when the orbit/scene
      camera toggle changes.
- Bug fixes
  - Three.js Package:
    - `autoAddObject()` no longer clears existing procedural textures (e.g.
      `DataTexture`) when Theatre has no image asset for a texture slot.

## 0.1.6

- New features
  - Three.js Package:
    - `buildExtension()` orbit camera now copies `near` / `far` from the active
      scene camera and supports syncing from an `OrthographicCamera` as well as
      a `PerspectiveCamera`.
- Maintenance
  - Published packages now ship dual CJS + ESM builds with `exports` maps
    (`@unseenco/backstage`, `@unseenco/backstage/studio`,
    `@unseenco/backstage/dataverse`, `@unseenco/backstage/react`,
    `@unseenco/backstage/threejs`). This lets Vite/Nuxt resolve the ESM entry
    and share peer dependencies such as `three` instead of nesting a second copy
    during CJS prebundling.

## 0.1.5

- Bug fixes
  - Fixed `@unseenco/backstage/threejs` importing remote-editor helpers from an
    unpublished `@unseenco/backstage/studio/remoteEditor` subpath; it now
    imports from `@unseenco/backstage/studio`.

## 0.1.4

- New features
  - **Static and transient props** — `sheet.object()` accepts `static` and
    `transient` prop path options. Static props are saved in project state but
    cannot be keyframed; transient props are session-only and excluded from
    exported state JSON. The Studio detail panel shows indicators for both.
  - Three.js Package:
    - `configureTheatreThreejs()` — set project-wide defaults for
      `autoAddObject` exclude/include options (merged with per-call options).
    - `autoAddObject()` — register Three.js `Object3D` instances on a Theatre
      sheet with auto-parsed transform, material, shader uniform, and texture
      props. Texture slots and shader uniform textures are transient image props
      (session-only). Shader uniforms support optional `gui` metadata
      (`min`/`max`/`step`, `type: 'texture'`).
    - `autoAddCamera()` — register a Three.js `Camera` with transform and camera
      props (focal length, near, far, zoom); includes a viewport selection
      hitbox for orbit-mode picking.
    - **Three.js orbit-mode tools** — camera frustum helper, line overlays for
      scene lines and `userData` curves, and interactive transform controls
      (gizmo edits write back to the sheet as undoable scrubs). Toolbar toggles
      persist per scene.
    - **Bidirectional selection sync** — when `autoAddObject()` and
      `buildExtension()` are used together, clicking a registered mesh in the
      viewport selects it in the outline; outline selection shows a `BoxHelper`
      in orbit mode.
- Bug fixes
  - Improved `DefaultValueIndicator` color transparency in the Studio detail
    panel.

## 0.1.3

- New features
  - **Docked mode** — dock the Studio UI to the edges of the screen so the
    viewport remains uncovered.
  - `@unseenco/backstage/threejs` — new Studio extension package for Three.js
    scenes: orbit/scene camera toggle, multi-scene toolbar flyout with per-scene
    persisted devtools state, and remote-editor isolation (main window stays on
    scene camera while the popup edits in orbit mode). See the
    [package README](https://github.com/craftedbygc/backstage/blob/main/packages/threejs/README.md).
  - **Outline visibility API** — `visible: false` on `project.sheet()` and
    `sheet.object()` keeps extension internals out of the Studio outline.
  - **Studio UI polish** — chordial tooltips and context menus; improved editor
    popovers; switch toolbar selected state matches pin button styling.
  - Sequence variant folders are hidden in the Studio project outline (sheets
    list) to reduce clutter.
- Bug fixes
  - Fixed collapsible sections in the vector prop editor.

## 0.1.2

- Maintenance
  - Release CLI publishing refactored to use Yarn.

## 0.1.1

- Maintenance
  - Repository URLs updated in package manifests for the Unseen Studio fork.
  - Enhanced CLI functionality for npm publishing.

## 0.1.0

Initial release of the
[Unseen Studio fork](https://github.com/craftedbygc/theatre). Packages are
published under the `@unseenco` npm scope.

- New features
  - **Sheet variants** — sheets can declare multiple sheet variants (e.g.
    `default`, `mobile`, `desktop`) via `sheet.declareSequenceVariants()`. Each
    variant has independent sequence data, so the same properties can be
    animated differently per variant without duplicating sheets. Runtime:
    `sheet.setActiveSequenceVariant()` switches which variant drives prop
    values; `onValuesChange` now receives a second argument `{variant}`. Studio:
    variant folders in the outline panel, per-variant static props, opt-in
    variant objects via context menu.
  - **Built-in remote editor sync** — cross-window editing is baked into
    `@unseenco/backstage` with no opt-in API. When a remote editor window is
    open (`#editor` in the URL hash), sheet object values, selection, and
    sequence position mirror automatically over `BroadcastChannel`. Studio adds
    an "Open remote editor window" button to the global toolbar; the main
    window's Studio UI hides while the remote editor is open and restores when
    it closes. Project state is pushed to other windows on disconnect.
  - **Custom core RAF driver** — exported `setCoreRafDriver()` so the core
    ticker can be driven from an external animation loop.
  - **Collapsed outline folders** —
    `sheet.declareOutlineNamespace(path, {collapsed})` declares a folder ahead
    of time (even when empty) and sets its default collapsed state;
    `sheet.setOutlineNamespaceCollapsed(path, collapsed)` forces a folder
    collapsed/expanded on load.
  - **Resizable details panel** — the detail panel can be resized by dragging
    its edge.
  - **Toggle timeline** — a toolbar button pins/unpins the sequence editor
    (timeline) panel.
  - **Non-undoable transactions** — `studio.transaction(fn, {undoable: false})`
    persists changes without recording them in undo history.
- Breaking changes
  - Package scope renamed from `@theatre/*` to `@unseenco/theatre-*` (e.g.
    `@unseenco/backstage`, `@unseenco/backstage/studio`).
  - Removed `@theatre/r3f`, `@theatre/remote`, `@theatre/theatric`, and the
    `benchmarks` workspace package.
  - Removed Studio update-checking UI and logic.

## Previous Theatre Versions

## 0.4.5

- New features
  - `sequence.attachAudio()` now uses an internal
    `[GainNode](https://developer.mozilla.org/en-US/docs/Web/API/GainNode)` that
    you can customize by connecting it to your own audio graph.

## 0.4.4

- New features
  - Implemented
    [@unseenco/backstage/browser-bundles](https://www.npmjs.com/package/@unseenco/backstage/browser-bundles),
    a custom build of Theatre.js that can be used via a `<script>` tag and a
    CDN. This should enable Theatre.js to be used in CodePen or projects that
    don't use a bundler.

## 0.4.3

- New features
  - `sequence.attachAudio()` now
    [accepts](https://github.com/craftedbygc/theatre/commit/3f0556b9eb66a0893b43e38a3ee889e13d3a6667)
    any `AudioNode` as destination.
  - Implemented `studio.createContentOfSaveFile()` for programmatically
    exporting the project's state.

## 0.4.2

- New features
  - `sequence.attachAudio` now handles autoplay blocking.
  - `studio.selection` and co have a more
    [lax](https://github.com/craftedbygc/theatre/commit/dcf90983a565e585661b631b457a807eb4a4d874)
    type constraint.
- Bug fixes
  - Fixed the builds of internal examples.

## 0.4.1

- Bug fixes
  - [Fixed](https://github.com/craftedbygc/theatre/commit/fe4010c2c64626029a26e29b9ad9104df9c56ad4)
    the jumping issue with `sequence.play({range})`.
  - [Fixed](https://github.com/craftedbygc/theatre/commit/769eefb5e521c8206152b0e23937d5a3cd872b8b)
    a typo in the `dependencies` field, thanks
    [Nikhil Saraf](https://github.com/nksaraf)!
