# Agent directions: several options in one go

Status: plan, 2026-12-22. Nothing is built. Ticket: "Allow mcp to save versions so you can get it to spin up multiple different directions in one go".

**Goal.** "Give me a few directions for the colours in this scene" gives options A, B and C in Studio. The person flips between them on the live page, applies one, or says "the blue from A, the red from B".

## Recommendation

**Build a small separate system, "options", on top of the agent's preview. Don't store options as versions.** An option is a named list of pending edits held in the open Studio tab. Today's preview is one such list; this allows several, with one on screen at a time.

Versions stay the way to keep or share a result: apply an option, then Save version. We do reuse the versions code that compares two states (`listChangedProps`).

| | Versions | Options |
| --- | --- | --- |
| Holds | The whole project state, plus the state it was built from | Only the props the agent changed |
| Lives | On the versions server; needs `remoteVersions` set up, and a sign-in or key | In the tab; works anywhere the agent's tools do |
| Seen by | Everyone on the site, at once | Only the person who asked |
| Throwaway ideas | Three rows per question in the shared list, deleted ones kept 30 days | Gone when dismissed |
| Your unsaved edits | Previewing hides them; "Edit from this version" replaces the state | Kept, with the option on top |
| Mixing A and B | Compare whole states; the merge dialog is dev only and compares one version with local | Pick props from each list |
| Several projects on a page | One version per project | One option can cover them all |

The cost: options don't survive a reload, and can't be sent to someone without saving a version first.

## Decisions for Ash

1. **Separate options, not versions?** Recommended: yes, as above.
2. **What happens to the other options after Apply?** Recommended: the bar closes, but they stay in memory until a new set starts or the page reloads, so "now add the red from B" still works. The alternative is to drop them on Apply.
3. **Is losing options on reload fine for the first release?** Recommended: yes. The pending preview is lost today too, and the agent still has the values in its conversation. Surviving a reload means making planned edits serialisable (step 6).
4. **May an agent save an option as a version by itself?** Recommended: no. The rule from side 2 stays: `saveVersion` only saves what the person has applied. That tool is its own ticket (side 2 plan, "Next steps" 5) and nothing here needs it.

## How it behaves

- **One set at a time**, up to 6 options. Studio gives each a letter (A, B, C…) and the agent gives it a short name ("Ocean"). People and agents can use either. Letters aren't reused within a set.
- **One on screen.** Showing B removes A's temporary transaction and runs B's edits in a new one. "Original" shows none.
- **Edits name their option.** Each edit is planned against the person's state plus that option, never against another option. If a different one is on screen, Studio swaps, plans and swaps back within one synchronous call, so the person's choice should stay put without a flicker (step 1 checks this).
- **A plain preview is already pending** when the agent wants options: `createOption` refuses with `PREVIEW_PENDING`, unless called with `from: "preview"`, which turns that preview into the first option. Nothing is dropped silently.
- **The person's unsaved edits** sit underneath and are shared by every option. Saving a version reads the state without the temporary transaction, so an option on screen isn't saved by accident.
- **The state changes while options exist** (a hand edit, undo, "Edit from this version", a merge):
  - Props an option doesn't touch keep the person's change in every option.
  - Props it does touch: edits write planned values, and a planned track replaces the whole track, so the option would overwrite the person's change. Each option therefore records the value it started from for every prop it touches. If that has changed when the option is shown, read or applied, the bar and the tools say so ("Box / colour changed since this was made"). The person can still apply it, or ask the agent to redo it.
  - If an edit no longer runs (its object is gone), that option is marked unavailable and the others carry on.
- **Undo.** Apply is one undo step, as today. Creating and switching options never enters the undo history.
- **Cleanup.** Dismiss drops the set. So does a reload, or a new set started after Apply.

**Depends on the sibling session:** how hand edits work during a pending preview (`previewSession.ts`). This plan needs them to go into the person's own state, not into the option. If that lands differently, revisit "The state changes" before step 1.

## Tools

New:

| Tool | Input | Output |
| --- | --- | --- |
| `createOption` | `{name, description?, from?}`; `from` is an option to copy, or `"preview"` | `{option: "A", name}`. A name already in the set gives `OPTION_EXISTS`, so a retry after a timeout can't make a duplicate |
| `getOptions` | `{option?}` | Every option: letter, name, whether it's shown, applied or out of date, and each changed prop with its value before and after. With `option`, also its edit calls with their arguments |
| `showOption` | `{option}`, or `"original"` | What is on screen now |
| `discardOptions` | `{options?}`; all when left out | What was dropped |
| `mixOptions` (step 4) | `{name, parts: [{option, props: [{object, propPath}]}]}` | A new option |

Changed:

- The seven edit tools, `getTrack`, `sampleValues`, `describeObject` and `describeProject` take an optional `option`. While a set is open, an edit without it fails with `OPTION_REQUIRED` rather than landing in whichever option is on screen. Without a set, everything works as today.
- `getPreview` and `discardPreview` keep their meaning for a plain preview, and point to `getOptions` and `discardOptions` while a set is open.
- There is still no apply tool. Only the person applies.

### "The blue from A, the red from B"

1. The agent calls `getOptions` and sees which props hold the blue in A and the red in B.
2. It creates option D and puts those values in it. A, B and C stay for comparison.
3. If both colours are on the same prop, or several props match, it asks. The skill will say so.

In the first release, step 2 is ordinary edit calls with the values it just read, which is enough for colours and other static props. `mixOptions` comes later because copying a whole keyframed track by hand is slow and loses exact handles. It works per prop, copies the finished value or track, and refuses the same prop from two options.

## Studio UI

The agent's bar (`UIRoot/AiBar.tsx`) grows a switcher; no new pane.

```
● Claude's options   [ Original | A Ocean | B Ember | C Mono ]   4 edits ⌄   Apply B   Dismiss
```

- The switcher is the existing `SegmentedControl`. The first option appears when it's created. Later ones join the switcher without taking over the screen.
- **Apply** names the option on screen, and is disabled on Original. **Dismiss** drops the set.
- The edit list opens as it does now, for the option on screen. Overwritten keyframes and out-of-date props use the existing warning style.
- Short of room, names go before letters do, with the name in a tooltip.
- It follows the refresh rules: `--studio-*` tokens, a CSS module, `data-*` states, no animation on switching, built in the gallery first. It still sits below the version preview bar when both show.

## Local bridge and hosted relay

Both send calls to the same action layer in the tab, so options need no new messages, storage or migration on either. What to watch:

- **Tool list:** the dev server serves a copy (`packages/dev-server/src/aiToolDefinitions.ts`), and the Worker bundles that. The hosted connector offers the new tools only after a redeploy, which needs Ash's go-ahead. Release Studio first.
- **Older Studio on a site with a newer Worker:** `createOption` returns `UNKNOWN_TOOL`, and an edit with `option` fails validation. No edit lands in the wrong place.
- **Several tabs:** a set belongs to its tab. After `useSession`, `getOptions` shows the new tab's.
- **Screenshots:** with the sibling's screenshot tool, the agent can `showOption`, take a screenshot and compare. That changes what the person sees, so the skill limits it to checking and ends on the first option.

## Build steps

Start once the sibling's `previewSession.ts` work is merged. **The smallest version worth shipping is steps 1 to 3:** make options, flip between them, apply one, mix static values.

| # | Step | Files | Tests | Model, effort |
| --- | --- | --- | --- | --- |
| 1 | Option set: create, show, plan into a hidden option, apply, dismiss, out-of-date check | `ai/previewSession.ts`, new `ai/optionSet.ts`; `listChangedProps` from `remoteVersions/changedProps.ts` | New `ai/optionSet.test.ts`: options don't leak into each other; hidden edits leave the shown one alone; apply is one undo step; hand edits survive; out-of-date and missing objects; a failing edit changes nothing | Opus, high |
| 2 | Tools and skill | `ai/toolDefinitions.ts` and its dev-server copy, `ai/runTool.ts`, `ai/readTools.ts`, `ai/callRunner.ts` (activity lines), `packages/backstage/skills/backstage-studio/SKILL.md`, `docs/guide/manual/dev-server.md` | `ai.test.ts`: each tool, `OPTION_REQUIRED`, `PREVIEW_PENDING`, retry; `mcp.test.ts` (copies equal); one pass through `hosted.test.ts` | Sonnet, medium |
| 3 | The switcher in the bar | `UIRoot/AiBar.tsx`, `AiBar.module.css`, the `studio-gallery` playground | Component test: switch, apply, dismiss, out of date. Then a real run on the playground, floating and docked, 1 and 6 options | Sonnet, medium; design check on the current model |
| 4 | `mixOptions` | `ai/optionSet.ts`, tool definitions, skill; the location handling in `remoteVersions/unsavedChanges.ts` is the pattern | Static and keyframed props, same prop twice, an out-of-date source | Opus, medium |
| 5 | Release, then redeploy the Worker (Ash's go-ahead) | none | Three directions over the hosted connector on the deployed demo | Sonnet, low |
| 6 | Later, if missed: options survive a reload, thumbnails in the switcher, "Save as version" on an option | to be planned | | |

Step 1 is the risky one. The rest is mostly wiring.
