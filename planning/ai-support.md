# AI support: options and recommendations

Status: exploration from 2026-12-20. Both sides have since been built; see
`ai-support-side1-plan.md` and `ai-support-side2-plan.md`.

There are two audiences:

1. **Coding agents** (Claude Code, Codex, Cursor) in a project that has `@unseenco/backstage` installed.
2. **People editing in Studio**, locally or on a remote link.

The finding that ties them together: both need the same thing underneath, a small typed set of Studio actions (read the project, animate a prop, set easing, and so on). Build that once and it serves an in-Studio chat, an MCP server for external agents, and any small or fast model added later. tldraw's agent kit, Rive and Spline all work this way.

---

## Side 1: coding agents using Backstage as a dependency

### Where it stands today

- **The published types look broken.**
  - `dist/core/index.d.ts` and `dist/studio/index.d.ts` import internal paths such as `@unseenco/backstage/sheets/BackstageSheet` and `@unseenco/backstage/studio/BackstageStudio`.
  - Those paths are neither in `dist` nor in `exports`. They only resolve in the monorepo, through tsconfig paths.
  - Both compat fixtures use `skipLibCheck`, which would hide it.
  - Consumers likely see `any` for `sheet.object()`, `sequence`, `IStudio` and the rest, so an agent gets no type feedback.
  - Fix this before anything else. Confirm it first with a fixture that has `skipLibCheck: false`.
- **Nothing in the npm tarball is aimed at agents.**
  - `files` is `README.md`, `dist/**` and `LICENSE*`.
  - The README links to `CHANGELOG.md`, `backstage/core/README.md` and `AGENTS.md`, none of which ship.
  - The docs site has no `llms.txt` and no Markdown export.
- **TSDoc is good on the core and the Studio API:** `getProject`, `onChange`, `val`, `ISequence.play`, `IStudio` and `initialize`. Gaps:
  - `gsap` has no docs at all.
  - The page-scroll helpers and the `types.*` constructors are thin.
  - Three doc links still point at `backstagejs.com`, and one example says `@theare/core`.
- **Theatre.js habits.** Agents trained on Theatre will write `@theatre/core` and `@theatre/studio`. They won't know the Backstage-only features: variants, `sequenceMode: 'page'`, the gsap bridge, `core-lite`, `backstage.config.json`, and the dev-server Vite plugin.
- **The state JSON has no schema.**
  - The only check is `definitionVersion`, and it is shallow.
  - `revisionHistory` drives Studio's conflict dialog.
  - Editing static overrides by hand is fine. Editing keyframes and tracks by hand is not safe.
- **The dev server is already an agent-usable API.**
  - `GET` and `PUT /__backstage/state/:id`, with headers, optional token, a revision precondition and backups.
  - Writes only reach disk. The open Studio page can't be driven this way.

### What the field does (late 2026)

- **AGENTS.md beats skills for reference knowledge.**
  - In Vercel's evals, a compressed docs index of about 8 KB in AGENTS.md passed 100%, against 79% for skills, because skills don't trigger reliably.
  - Next.js now ships docs inside the package (`node_modules/next/dist/docs/`) and generates an AGENTS.md that points there. It dropped its knowledge skills and kept workflow skills only.
- **Skills, the cross-vendor SKILL.md standard, suit multi-step workflows.**
  - TanStack Intent (alpha) ships `skills/` inside npm packages and wires them up with `intent install`.
  - `npx skills add` is the common installer.
- **Creative tools ship MCP servers plus skills.**
  - Motion's `npx motion-ai` adds a skill and an MCP server. The live editor tools are paid.
  - Spline and Rive have MCP servers bridged to the open editor.
  - Remotion leans on skills.
- **llms.txt** is cheap but barely read by crawlers, and there is no vendor confirmation that coding agents use it. **Context7** listing is a form submission plus `context7.json`.

### Options

| # | Option | Effort | Value |
|---|---|---|---|
| 1a | Fix the bundled `.d.ts`, the stale links and the README links | S | High: types are the agent's main feedback loop |
| 1b | Ship version-matched docs in the package (`dist/docs/`: guide Markdown plus generated API Markdown) and a compressed `AGENTS.md` index. Include a "this is not Theatre.js" section with the import map and the Backstage-only features | S–M | High, and the best-evidenced pattern |
| 1c | Add `npx backstage agents` (next to `backstage dev`) to write or update a marked block in the project's `AGENTS.md` and `CLAUDE.md` that points at `node_modules/@unseenco/backstage/dist/docs` | S | High: makes 1b discoverable |
| 1d | Ship a JSON Schema for the on-disk state and a `backstage validate` command, with docs saying what is safe to hand-edit | M | Medium-high: stops silent corruption |
| 1e | Ship a few workflow skills in `skills/`, compatible with TanStack Intent and `npx skills` | S each | Medium. Candidates: "set up Studio and the dev server", "animate a Three.js scene", "write an extension", "page-scroll sequence" |
| 1f | Add `backstage mcp`, an MCP server bundled with the dev server. It offers docs search, read and validated write of state files, and live tools from Side 2 when Studio is open, bridged through the dev server | M–L | High once Side 2's actions exist. This is how a coding agent edits keyframes properly |
| 1g | Publish `llms.txt` and `llms-full.txt` on the docs site, and list Backstage on Context7 | XS | Low but nearly free |

### Recommendation

Do 1a, 1b and 1c now. They are small, independent of everything else, and cover most of the value. Add 1g alongside them because it costs almost nothing. Then do 1d. Leave 1f until the Side 2 actions exist, because it reuses them. Keep skills (1e) to two or three workflows, not reference material.

---

## Side 2: an assistant inside Studio

### Where it stands today

- **Every UI edit can be done in code, but only through private Studio internals** (`stateEditors` inside `Studio.transaction` and `tempTransaction`).
  - The public `studio.transaction().set` can't create tracks, change easing, set sequence length, or move or delete keyframes.
  - It also throws on `enum` props.
- **`tempTransaction` returns `{commit, discard}`.** That gives a built-in "preview, then Apply or Discard" flow, with undo as a fallback.
- **Prop types are readable through `corePrivateAPI(obj).template.staticConfig`.**
  - They contain functions, so turning them into JSON needs a schema extractor. `iteratePropType` already walks them.
  - `createContentOfSaveFile` adds a revision entry, so it isn't a pure read.
- **The assistant can't create objects or sheets.** App code creates those, so that kind of request belongs to Side 1.
- **Easing is cubic-bezier only.** "Bounce" has to be an overshoot preset or several keyframes.
- **There is no visual capture today.** Checking the result means sampling values numerically at chosen times. Three.js screenshots could come later through the renderer the extension owns.
- **UI:** there is no command palette. Two places a chat could live:
  - A Chat tab in the right-hand slot that Details and Versions share. This is the natural place in the refreshed UI.
  - An extension pane, which gets a DOM node but only the public API.
  - Either way, it must be hidden in Studio Lite.
- **Where the model call can run:**
  - Locally, a new dev-server route in the user's Node process, reading the key from env.
  - On remote links, a new route on the `backstage-versions` Worker, guarded by the site key.
  - `RemoteVersionsProvider` is a ready precedent for a pluggable `AiProvider`.

### About "Jev"

- **What it is.** Jev is most likely TypeSafe AI's "System One" model. It is a **hosted** decision model: it chooses one action from an indexed set, it doesn't write prose, and it is fast and cheap (70–500 ms, vendor-claimed).
  - It is in early access and also offered through gateways (AI/ML API as `typesafe/jev`).
  - It is not a WASM or browser model.
- **Where you probably saw it.** Motion Studio's built-in agent "Ultramotion" uses Jev for quick edits. Heavier work goes to the user's own Claude, Codex or Cursor through their SDKs, running locally.
- **Fit for us.** It could suit "which action?" routing for small edits. It is unproven at producing parameters such as keyframe values and bezier handles, which our edits need.

### Options

| # | Option | Where it runs | Notes |
|---|---|---|---|
| A | **Typed Studio action layer, with a frontier model behind a server proxy** | Tools run in the browser in a `tempTransaction`. The model call goes through the dev server locally and the Worker remotely | **Recommended core.** Keys never reach the browser. Same tools as 1f |
| B | Fast decision model (Jev, or Haiku-class) as a front router for one-shot edits | Server proxy | Later optimisation for latency and cost. Test Jev on parameter output before committing |
| C | Fully in-browser model (WebLLM with Qwen3 4–8B on WebGPU, or Chrome's Gemini Nano Prompt API) | Client | Hundreds of MB to several GB to download, no published tool-calling benchmarks, and Nano has no native tool use. Only worth it for narrow fixed-schema edits. Experiment only, behind our own eval |
| D | Hand off to the user's own coding agent (Motion Studio style: Studio sends the request to the dev server, which runs it through the Claude Agent SDK or Codex) | Local only | The only route that can add objects or change code. Needs the user's own subscription or key. Not possible on remote links |
| E | No built-in agent: expose Studio over MCP (1f) and let the user's agent drive it, as Rive and Spline do | Local only | No hosting cost. Falls out of A plus 1f anyway |

### Recommendation

1. **Build the action layer first** in `backstage/studio/src/ai/`, with about 10 tools over `stateEditors`.
   - Read:
     - `describeProject`: a compact summary plus a JSON prop schema. Skip the Studio project and extension sheets.
     - `getSequence`
     - `sampleValues(object, path, times[])`
   - Edit:
     - `setStatic`
     - `animateProp`: makes the prop sequenced, adds keyframes and handles, and extends the length if needed.
     - `setEasing`, using named presets plus raw bezier
     - `deleteKeyframes`
     - `setSequenceLength`
   - Navigate: `select`, `play` and `scrub`.
   - Each request runs in one `tempTransaction`, so the user sees a preview and chooses Apply or Discard.
   - Validate every argument against the prop schema.
2. **Local chat first (option A through the dev server)**, using the user's env key. A Chat tab goes in the right-hand slot.
3. **Bridge the same tools out over MCP (1f)**, so Claude Code and Codex can drive a live Studio (option E for free).
4. **Remote links through the Worker.**
   - It needs a per-site opt-in flag, per-site and per-key quotas, and rate limiting (still to be built).
   - The model key is a Worker secret.
   - Watch the Free plan limits. Waiting on the model's response shouldn't count as CPU time, but check subrequest and duration limits with streaming.
5. **Later:** a fast-model router (B), and the hand-off to a coding agent for "add a new object" requests (D). Only then the WebGPU experiment (C).

### Security notes

- Treat object names, string props, imported JSON and GLTF metadata as untrusted prompt input.
  - Give the model a closed set of actions only: no network, file system or code execution.
  - Always preview, and confirm destructive actions.
- On remote links the "Everyone" site key is shared widely. AI spend needs its own quota, separate from version saves.
- Never accept a pasted model key in the browser on remote links.

## Questions for Ash

- **Who pays on remote links?** Options are Unseen's key through the Worker with quotas, or a per-site client key stored as a Worker secret.
- **Model choice in Studio:** Haiku-class for speed by default, with Sonnet for multi-step requests? Or one model?
- **Product question:** should the Studio assistant ever reach code (option D), or stay limited to editing animation data?
