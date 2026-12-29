---
title: Merging versions
order: 6
hidden: true
---

# Merging versions

Take a version someone saved, on the live site or on your own computer, into
your project. Reviewers' side: [Versions for reviewers](./reviewing.md).

<DemoLink name="remote-versions" query="mode=dev">
  The developer's side: preview the sample versions and merge one. In the demo
  they stay in your browser.
</DemoLink>

## Review a version

Locally (`mode: 'dev'`), choose **Versions** in the toolbar. Each project's
remote versions are filtered by **Open**, **Merged** or **Dismissed**, with
requested ones first. Besides **Preview**, rename and delete, a version shows:

- **Based on**: the revision of the build the reviewer started from, and how far
  your local state has moved on ("3 revs behind local", or "older build").
- **Changes**: "9 props · 3 conflicts", or "9 props · merges cleanly", worked
  out against your local state.
- **Merge…**, and **Dismiss** (**Reopen** once dismissed).
- **⋯ More**: **Download JSON** for the version's state, and **Reopen** on a
  merged one.

## Merge it

**Merge…** opens a full-screen dialog that compares three states, each with its
own colour:

- **Remote**: what the reviewer saved.
- **Local**: your current state in this browser.
- **Published**: the state the reviewer's build was deployed with, the common
  starting point of the other two.

On the left is a tree of changed sheets, objects and props, with a dot on
anything unresolved. The table lists each change in its Published, Remote and
Local forms, and a **Use** column for your choice. Changes only one side made
are picked for you. Where both sides changed the same thing differently you have
a **conflict**, which starts unresolved. Use the **All / Conflicts /
Unresolved** tabs to focus, and **Accept theirs**, **Accept mine** or **Restore
auto-merge** to decide many rows at once. Select a row for detail: keyframes and
tracks show as a timeline per side, other changes field by field.

For a change that exists only in your local state, **Accept theirs** reverts it
to the published value, so use it deliberately.

When nothing is unresolved, choose:

- **Apply to browser state**: puts the merged result into Studio in this browser
  only. It is one undo step.
- **Apply & save to project**: applies it, writes the project file through the
  dev server, and marks the version **Merged** so reviewers can see it was
  taken. It needs a running dev server; if the file can't be saved or downloaded
  the version isn't marked merged.
- **Download merged JSON**: gives you the result as a file.

After saving, review the diff in git, commit and deploy as usual.

## Publish requests

When someone
[asks for a version](./reviewing.md#ask-for-a-version-to-be-published), every
developer with that project open gets a notification with the note, **Review**
(opens the merge dialog) and **Dismiss request**. Studio checks when the page
loads and then once a minute while the tab is visible. It needs a key or a
sign-in, and never asks for one by itself.

- The first developer to answer answers for everyone, and the others see who it
  was.
- Closing the notification only hides it for you. The version stays first in the
  panel's **Open** list.
- Publishing after **Edit from this version** counts too: Studio marks the
  version merged, with **Reopen** in the notification if it isn't done yet.
- **Reopen**, under **⋯ More** on a merged version, puts it back to open.

## Versions on this computer

Trying a few ideas? Press **Save version** in the toolbar to keep the current
state under a name, then carry on. It needs nothing but the dev server: no
account, no key and no options. Saving a version never changes your state file.

**Versions** lists them:

- **Preview** shows a version on the page without touching your edits.
- **Use this version** makes it your current state, in one step you can undo. If
  you've published since you saved it, **Merge…** comes first, so you can keep
  the newer work too.
- **Rename** and **Delete** (with **Undo**), and under **⋯ More**, **Download
  JSON** and **Merge…**.

A version holds Studio's values and animation, not your code. If the page's code
has changed since, values for objects that no longer exist do nothing.

Versions are files in `.backstage/versions/`, next to `backstage.config.json`,
which git ignores. So only you see them, they don't follow you to another clone
or git worktree, and `git clean -fdx` deletes them. The project has to be in
`backstage.config.json`. Deleted ones are removed for good after 30 days.

With [remote versions](./versions-setup.md) set up too, the panel has two
groups, **On this computer** and **Remote**, and **Save version** asks where to
save. It starts on **Remote** and remembers your last choice. **Share…**, under
**⋯ More** on a version of yours, moves it to the versions server, where
everyone on the site can see it. If the upload fails, yours stays where it is.
The deployed site only has the versions server.
