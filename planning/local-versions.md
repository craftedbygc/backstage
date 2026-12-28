# Local versions

**Status:** built 2026-12-28, all four steps, with every recommendation below.
Merged into main, not released yet. Ticket: "For when you're spinning up
something locally without a server yet. Like a designer building with Claude
then trying different ideas".

**Goal.** With nothing set up but the [dev server](./dev-server.md), save the
current state under a name, try something else, and flip between the results.

## Recommendation

**A local version is an ordinary version kept on this computer.** The dev server
stores it in `.backstage/`, which git ignores. Studio reads it through the same
`RemoteVersionsProvider` interface as remote versions, in the same Versions
panel. No versions server, key or sign-in.

There are then two concepts, not three:

|            | Versions                                                        | Agent options ([plan](./agent-directions.md), not built) |
| ---------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| What it is | A named state you chose to keep                                 | Ideas an agent offers before you've chosen               |
| Lives      | On this computer, or on the versions server                     | In the open tab                                          |
| Ends       | When you delete it                                              | On reload or Dismiss                                     |
| Holds      | The whole project state                                         | Only the props the agent changed                         |
| To keep it | **Share…** copies one from this computer to the server (step 4) | Apply it, then Save version                              |

"Local or remote" is where a version is kept, not another kind of thing.

**Build this before agent options, then decide if options are still needed.**
The ticket's case already works without them: ask Claude, Apply, Save version,
ask for the next idea. Options would add several ideas from one request, and
mixing them.

**It saves Studio's state, not code.** If Claude also changes the page's code
between ideas, an older version still loads, but values for objects that no
longer exist do nothing. Trying different code needs git branches.

## How it behaves

- **Turning it on:** nothing to do. Without `remoteVersions` in the code, a
  connected dev server makes **Save version** and **Versions** appear.
- **Save version:** the same popover, without "Your name". Its note says "Kept
  on this computer, not in git". Each changed project gets its own version, as
  today.
- **The panel:** one list, newest first, with Preview, Rename, Delete (with
  Undo) and a main button, **Use this version**. Merge… and Download JSON are in
  the row's menu. No Open / Merged / Dismissed tabs: they are for reviewing
  other people's work.
- **Use this version** is today's "Edit from this version": it replaces the
  working state in one undo step. If the state file has been published since the
  version was saved, the row offers **Merge…** first, so newer work isn't lost.
- **Publish** still writes the state file. Saving a version never does.
- **Wording:** "On this computer", never "Local". The merge dialog already calls
  the working state "Local". Its other side reads "Version" instead of "Remote"
  for these.

### When a versions server is added later

- Nothing is moved or uploaded by itself. The panel shows two groups, **On this
  computer** and **Remote**.
- **Share…** on a local row saves a copy to the server through the normal
  `save()` call, with the same name, note and both states. The signed-in person
  becomes the author and the server gives it a new id and date. Once that
  succeeds, the local one is deleted (restorable for 30 days), so it isn't
  listed twice.
- **Save version** in dev asks where: **Remote** (as today) or **This
  computer**, remembering the last choice. Deployed sites only ever save to the
  server.

## Where it is stored, and who sees it

`<config folder>/.backstage/versions/<project>/<id>.json` holds the name, note,
date and counts; `<id>.body.json` holds the state and the state file it was
compared with. Two files, so listing doesn't read every state. It is the layout
of the versions server's file storage.

- `.backstage/` already has a `.gitignore` that ignores everything in it
  (backups and the MCP token live there).
- Seen by whoever opens the page from this checkout. Other developers don't get
  them, and **neither does another git worktree or a fresh clone**.
  `git clean -fdx` deletes them.
- No limit on how many. Deleted ones are removed for good after 30 days, checked
  when the next version is saved.

Why not elsewhere:

- **Browser storage:** `localStorage` holds about 5 MB and Studio's own state is
  in it. Both it and IndexedDB belong to one browser and one port, so a new port
  would show an empty list. Using it as a fallback means two stores to
  reconcile.
- **Committed to git:** each version is two whole state files. Trying ideas
  would fill diffs, and deleting one wouldn't shrink the repo.

## What it reuses

- Everything in `backstage/studio/src/remoteVersions/`: preview, three-way
  merge, change counts, saving. Plus the panel and `SaveVersionPopover`.
- `packages/server/src/storage/fs.ts` as the pattern for the files, and its
  `conformance.ts` suite as the test. The server package already depends on the
  dev server, so the dev server can't import from it: the store is a small
  module of its own, and the server's tests run the suite against it.
- The dev server's checks (host, origin, `x-backstage-dev` header, optional
  token), `ensureDataDir`, atomic writes and `validateProjectState`.
- **Not** the whole versions server mounted locally, as the playground does.
  That brings accounts, keys, sign-in and the admin page into a published
  package.

New:

- Dev server routes `GET` and `POST /versions/:projectId`, `GET`, `PATCH` and
  `DELETE /versions/:projectId/:id`, and `POST …/restore`. `PATCH` and `DELETE`
  must be added to its CORS methods. `/health` gets `versions: true`.
- `localVersionsProvider` in Studio, with no `accessKey` or `signIn`.
- Studio reads a single `remoteVersionsConfig` in about ten places. The panel,
  toolbar and shortcuts move to a new "which places have versions" value. The
  account button, agent relay and connect prompt stay on `remoteVersionsConfig`,
  because they are about the hosted server.

## Permissions

- Anyone who can reach the dev server can do everything, as with the state file
  today. It answers only local hosts and origins unless configured otherwise.
- Only projects in `backstage.config.json`, with the message Publish already
  shows for the others.
- Agents get no new tool here. `saveVersion` stays its own ticket, with its
  settled rule: applied edits only.

## When things go wrong

| Case                                                       | What happens                                                                                          |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Offline                                                    | Everything works                                                                                      |
| No dev server at start                                     | Save version and Versions stay hidden, unless a versions server is set up. The guide says what to run |
| Dev server stops                                           | The panel shows its error state with Retry. A failed save keeps the popover open with what was typed  |
| Signed out                                                 | Only Share… needs access. It opens the usual sign-in dialog                                           |
| Share… fails or is too large (1.5 MB on the hosted server) | The local version stays, with the server's message                                                    |
| Same version changed in two tabs                           | The last rename wins. Deleting one being previewed shows the existing "deleted" warning               |
| Two developers at once                                     | Each has their own files, so they never meet                                                          |
| A damaged file                                             | That row is skipped and logged; the rest still list                                                   |

### Watch out for

- **Using an older version after publishing.** A version brings its own revision
  history, which lacks the revision published since. On the next reload Studio
  would ask whether to keep the browser's state or the file's
  (`initialiseProjectState.ts`). "Use this version" must add the current file's
  revision to the history it writes. Remote versions have this today; the fix
  covers both.
- **Every save adds a revision**, and only 50 are kept. Fifty saves without
  publishing would push the file's revision out and cause the same question.
  Saving a local version shouldn't add its revision to the working state.

## Build steps

**The smallest version worth shipping is steps 1 to 3.** No migration and no
Worker deploy.

| #   | Step                                                                                                 | Tests                                                                                                   | Model                                     |
| --- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| 1   | Dev server: version files, routes, health flag, 30-day clean-up                                      | Conformance suite; bad ids and paths; refused hosts and origins; damaged file                           | Sonnet                                    |
| 2   | Studio: the provider, the "places" value, versions on with only a dev server, the two revision fixes | Provider against the real handler; save, publish, use an older one, reload: no question asked; 60 saves | Opus                                      |
| 3   | Panel, popover and merge wording for local versions; guide and changelog                             | Component tests, then a real run on a playground page with no `remoteVersions`, floating and docked     | Sonnet, design check on the current model |
| 4   | With a server too: two groups, Share…, where to save                                                 | Share, a failed share, signed out                                                                       | Sonnet                                    |

Step 4 should follow soon. Until it's built, adding a server hides local
versions from the panel (the files stay on disk).

**Order with [publish requests](./publish-requests.md):** this first. It needs
no deploy, and both change `VersionsPanel.tsx` and `remoteVersions.ts`, so their
Studio halves shouldn't be built at the same time. The server half of publish
requests touches none of the same files and can run alongside.

## Decisions (Ash, 2026-12-28)

1. **Keep them out of git?** **Yes.** The cost is that they don't follow you to
   another worktree or computer.
2. **Dev server only, no browser storage?** **Yes.** Without a dev server there
   is no Save version.
3. **On by default, with no option to set?** **Yes.** The designer in the ticket
   shouldn't have to configure anything.
4. **With a server set up, can you still save to this computer?** **Yes**,
   starting on Remote as today and remembering your choice.
5. **Does Share… move the version or copy it?** **Move**, so one idea isn't
   listed twice.
6. **Hold agent options until this has been used?** **Yes.**

## Who it's for

"Building with Claude" means designers using Claude over MCP, not developers
changing code with it, so versions of the state are enough.

Local versions need a dev server, so they cover a page on your own machine. On a
deployed site a designer and Claude have remote versions only, which everyone on
the site sees. Private drafts there would be a separate feature on the versions
server.

## How it differs from the plan

- The dev server's store is plain functions, not the server's `VersionStore`, so
  the conformance suite doesn't run against it. Its own tests go through the
  HTTP handler instead (`packages/dev-server/src/versionFiles.test.ts`).
- The "places" value is `versionPlaces()`. `localVersions.studio.test.ts` runs
  Studio's side against the real handler.
- There are no component tests: Studio has no setup for them. The panel, popover
  and merge dialog were checked in a browser, floating and docked.
