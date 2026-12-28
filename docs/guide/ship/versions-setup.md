---
title: Set up versions
order: 4
hidden: true
---

# Set up versions

Reviewers shouldn't need your repo. With **remote versions**, someone opens a
deployed copy of your site, tweaks the animation in Studio and saves it as a
named **version**. Back on your machine you see that version in Studio, preview
it, merge it with your own changes and save the result into the project through
the [dev server](./dev-server.md). The live site never changes until you merge a
version, commit and deploy.

What reviewers do with it is in [Versions for reviewers](./reviewing.md); your
side is in [Merging versions](./merging-versions.md).

Versions live on a **versions server**. Unseen hosts one at
`https://backstage-server.unseen-studio.workers.dev/v1`, which Studio uses by
default; you can also
[run your own](./versions-server.md#run-the-versions-server). You need a
**site** on it for your project, with its id and access key. Whoever holds your
account's admin key creates them on
[the admin page](./versions-server.md#the-admin-page).

::: info Accounts on the hosted server

Unseen's server is only for Unseen's own projects for now. Public accounts are
planned; until then, run your own server.

:::

## 1. Set it up in code

Add the `remoteVersions` option to `studio.initialize()`. Without it, Studio
only keeps versions
[on your own computer](./merging-versions.md#versions-on-this-computer), and
none of the remote UI shows.

```ts
import studio, { httpVersionsProvider } from '@unseenco/backstage/studio'

studio.initialize({
  remoteVersions: {
    mode: import.meta.env.DEV ? 'dev' : 'remote',
    provider: httpVersionsProvider({
      site: 'acme-website',
      devKey: import.meta.env.VITE_BACKSTAGE_KEY,
    }),
  },
})
```

- `mode` only decides which UI shows. `'remote'` (on the deployed site) gives
  reviewers **Save version**, the **Versions** panel, preview and **Request
  publish**. `'dev'` (locally) adds the merge tools.
- `site` is the site id the server knows your site by.
- `endpoint` (optional) is the versions server's API root, ending in `/v1`. It
  defaults to Unseen's hosted server (`DEFAULT_VERSIONS_ENDPOINT`); set it when
  you host your own, e.g. `endpoint: 'https://versions.example.com/v1'`.
- `devKey` is an access key for local development only (see below).

To keep versions somewhere else entirely, write
[your own provider](./versions-server.md#use-your-own-backend).

Whether Studio loads on the remote site at all is up to you. A common choice is
to
[load it only when `backstage` is in the URL](./studio-on-a-live-site.md#load-studio-from-the-url),
so ordinary visitors never download it. Studio itself opens without a key and
only asks for one when it's needed. The projects involved are the ones you
already pass to `getProject(id, { state })`: each project's id is its own bucket
of versions, so there's no project picker.

## 2. Access keys

Anyone holding a site's **access key** (`bs_site_…`) can list, save, rename,
delete and merge that site's versions. With a key, a reviewer types their name
the first time they save, and it's remembered in their browser. Where it's set
up, people can [sign in](#sign-in-instead-of-a-key) instead.

Keys never go in a build. They arrive three ways:

- **A link.** Share `https://review.example.com/?backstage=bs_site_…`, or better
  `https://review.example.com/#backstage=bs_site_…`. The part after `#` never
  reaches a server log. Studio stores the key in the browser's `localStorage`
  and removes it from the address bar. (Studio takes a key from any param, so
  this also works with a param name of your own.)
- **The dialog.** If Studio has no key when someone presses **Save version** or
  opens **Versions**, it asks for one (**Enter access key**), checks it with the
  server and stores it. If a stored key is later revoked, it asks again. The
  Versions panel's footer has a **Forget key** link.
- **`.env.local`, for you.** In dev, put the key in a git-ignored file and pass
  it as `devKey` (as above):

  ```sh
  # .env.local
  VITE_BACKSTAGE_KEY=bs_site_…
  ```

  A `devKey` wins over a stored key.

Because a link can carry a key, make your remote site send
`Referrer-Policy: no-referrer` so the address never leaks to third parties.

When the server has a key secret, every new site gets a **default key** named
"Everyone", which the admin page can show again and rotate. Teams that share one
key per project need nothing else. You can also issue named keys per site (one
per reviewer, say) and revoke them one by one.

### Sign in instead of a key

::: info Where it works

Signing in works on Unseen's hosted server and on your own Cloudflare Worker
with Google set up, for Google Workspace accounts whose domain the server lists
for your account. The Node server only has keys.

:::

The dialog leads with **Sign in with Google** and keeps **Use a key instead**
below it. Signing in:

- opens a pop-up from your click (allow pop-ups for the site if your browser
  blocks it) and keeps you signed in on that site for up to 30 days;
- puts your name on versions you save, so Studio doesn't ask for it;
- lets you rename and delete the versions you saved while signed in, but not
  other people's (see below);
- is what lets [an AI agent you use](../agents/edit-a-live-site.md) connect to
  your open tab. A key can save versions but can't connect an agent, and an
  agent only ever reaches its own person's tabs.

**Who can rename and delete.** Any of the site's access keys, and the admin key,
can rename, delete and restore every version. Someone who is only signed in can
do that for their own versions; versions saved with a key belong to nobody, so
they need a key too. If you're signed in and this browser also has a key (from a
link, the dialog or `devKey`), you can change all of them. Everyone can still
preview, merge and dismiss any version.

The account button, next to the bell in the toolbar, is where you **Sign in**
and **Sign out**; signed in, it shows your initials. If the session ends or is
revoked, Studio asks you to sign in again the next time it needs to.

Sign-in only works from page origins listed in the site's allowed origins. A
site with none listed keeps using its key. Two wildcards are allowed:
`http://localhost:*` for any local port, and
`https://deploy-preview-*--your-site.netlify.app` for one site's deploy previews
(the `*` has to be followed by `--` and the site's name). Don't send a
`Cross-Origin-Opener-Policy: same-origin` header on the page that hosts Studio:
it cuts the pop-up off from the page.
