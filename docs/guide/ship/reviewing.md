---
title: Versions for reviewers
order: 5
hidden: true
---

# Versions for reviewers

Change the animation on the review site, save it under a name, and ask a
developer to put it on the live site. Nothing you do here changes the site for
visitors, and you don't need to write any code.

Developers: set this up with [Set up versions](./versions-setup.md), and take
versions in with [Merging versions](./merging-versions.md).

<DemoLink name="remote-versions" query="mode=remote">
  Practise on a launch page: try the sample versions, or move something and
  save your own. In the demo they stay in your browser.
</DemoLink>

## Before you start

Open the link your team sent you. It may carry an access key, which Studio keeps
in your browser. Otherwise, the first time you save or look at versions, Studio
asks you to **Sign in with Google** or enter a key: ask whoever runs the site.

Edit the animation as usual ([tour of Studio](../studio/index.md)). Your edits
stay in your browser until you save a version.

## Save a version

Press **Save version** in the toolbar and fill in:

- **Your name** (asked once; not at all if you're signed in).
- **Version name**, for example "Hero intro, slower ease".
- **Note** (optional): what changed, and why.

The box below shows how many props you changed, compared with the site as it is.
**Save version** makes it visible to everyone with access to the site. If an AI
agent's changes are waiting for you, Apply or Discard them first.

## The Versions panel

Choose **Versions** next to **Details** in the toolbar. It takes the Details
pane's place, until you click an object in the outline or the sequencer. Each
row shows the version's name, who saved it, when, and how many changes it holds.

<Shot name="versions" alt="The Versions panel listing saved versions" />

- **Preview** (the eye) shows the version on the page. Your own edits are kept
  and come back when you press **Exit preview** in the bar at the top. **Edit
  from this version** makes it your working state instead; save it as a new
  version when you're done.
- **Rename** edits the name in place.
- **Delete** asks first, then offers **Undo** for a few seconds. After that, a
  deleted version can still be restored for 30 days: ask whoever runs the site.

If you're signed in without a key, you can rename and delete only
[your own versions](./versions-setup.md#sign-in-instead-of-a-key).

The list refreshes on its own, and the arrow at the top refreshes it now.

## Ask for a version to be published

1. On the version's row, press **Request publish**. Add a note if it helps, and
   your name if asked. You can ask for anyone's version.
2. The row now shows **Requested**, who asked and your note. Everyone with
   access sees it. **Withdraw request** takes it back (signed in without a key,
   only your own).
3. A developer is told, looks at the version, and merges it into the project or
   dismisses the request.
4. Once merged and deployed, Studio tells you it's live, and so it tells whoever
   saved the version. You see it when you next open the site in the same
   browser, or in any browser if you're signed in.

<Shot name="publish-request" alt="Asking for a saved version to be published" />

The row's badge says where it has got to:

| Badge         | Means                                                            |
| ------------- | ---------------------------------------------------------------- |
| **Requested** | Waiting for a developer.                                         |
| **Merged**    | A developer took it into the project. It's waiting for a deploy. |
| **Live**      | The site you're looking at has it.                               |
| **Dismissed** | A developer turned the request down. You can ask again.          |

### If you're the developer

A notification shows the request with **Review** and **Dismiss request**.
**Review** opens the merge dialog; **Apply & save to project**, then commit and
deploy. Each version also has a **Dismiss** button in the Versions panel, and
**Download JSON** under **⋯ More**. Details:
[Publish requests](./merging-versions.md#publish-requests).
