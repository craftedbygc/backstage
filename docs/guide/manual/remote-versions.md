# Remote versions: review on a deployed site

Reviewers shouldn't need your repo. With **remote versions**, someone opens a
deployed copy of your site (a "remote" site), tweaks the animation in Studio and
saves it as a named **version**. Back on your machine you see that version in
Studio, preview it, merge it with your own local changes and save the result
into the project through the [dev server](./dev-server.md).

Versions live on a **versions server**. Unseen hosts one at
`https://backstage-server.unseen-studio.workers.dev/v1`, which Studio uses by
default; you can also [run your own](#run-the-versions-server). The live site
never changes until you merge a version, commit and deploy.

## 1. Set it up in code

Add the `remoteVersions` option to `studio.initialize()`. Without it, Studio
only keeps versions
[on your own computer](./dev-server.md#versions-on-this-computer), and none of
the remote UI shows.

```ts
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'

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
  reviewers **Save version**, the **Versions** panel and preview. `'dev'`
  (locally) adds the merge tools.
- `site` is the site id the server knows your site by.
- `endpoint` (optional) is the versions server's API root, ending in `/v1`. It
  defaults to Unseen's hosted server (`DEFAULT_VERSIONS_ENDPOINT`); set it when
  you host your own, e.g. `endpoint: 'https://versions.example.com/v1'`.
- `devKey` is an access key for local development only (see below).

Whether Studio loads on the remote site at all is up to you. A common choice is
to
[load it only when `backstage` is in the URL](./studio.md#load-studio-from-the-url),
so ordinary visitors never download it. Studio itself opens without a key and
only asks for one when it's needed. The projects involved are the ones you
already pass to `getProject(id, {state})`: each project's id is its own bucket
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
  **Versions**, it opens **Enter access key**, checks the key with the server
  and stores it. If a stored key is later revoked, the dialog opens again. The
  panel footer has a **Forget key** link.
- **`.env.local`, for you.** In dev, put the key in a git-ignored file and pass
  it as `devKey` (as above):

  ```sh
  # .env.local
  VITE_BACKSTAGE_KEY=bs_site_…
  ```

  A `devKey` wins over a stored key.

Because a link can carry a key, make your remote site send
`Referrer-Policy: no-referrer` so the address never leaks to third parties.

When the server has a key secret (see below), every new site gets a **default
key** named "Everyone", which the admin page can show again and rotate. Teams
that share one key per project need nothing else. You can also issue named keys
per site (one per reviewer, say) and revoke them one by one.

### Sign in instead of a key

::: info Where it works Signing in works on Unseen's hosted server and on your
own Cloudflare Worker with Google set up, for Google Workspace accounts whose
domain the server lists for your account. The Node server only has keys. :::

The dialog leads with **Sign in with Google** and keeps **Use a key instead**
below it. Signing in:

- opens a pop-up from your click (allow pop-ups for the site if your browser
  blocks it) and keeps you signed in on that site for up to 30 days;
- puts your name on versions you save, so Studio doesn't ask for it;
- lets you rename and delete the versions you saved while signed in, but not
  other people's (see below);
- is what lets an AI agent you use connect to your open tab. A key can save
  versions but can't connect an agent, and an agent only ever reaches its own
  person's tabs.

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

### Connect an AI agent

An AI agent such as Claude can edit the Studio tab you have open on a remote
site. You need to be signed in there, and the site needs **agents turned on** on
the [admin page](#the-admin-page) (they're off by default).

Once you're signed in on a site with agents turned on, the toolbar shows
**Connect Claude** with these steps, until an agent first reaches your tab or
you hide it.

If you have already connected Claude with the account you're signed in with, the
button says **Ask Claude** instead and goes straight to starting a chat. It does
the same if your organisation has
[auto-connect](#connect-claude-for-a-whole-organisation) set up.

If your organisation has added Backstage to Claude without auto-connect, you
still connect it yourself, once: open
[your connectors](https://claude.ai/customize/connectors/yours), find
**Backstage** and press **Connect**, then carry on from step 2. Claude can't use
Backstage until you do.

1. In your agent, add a custom connector (a remote MCP server) with the URL
   `https://backstage.unseen.co/v1/mcp`. In Claude that's **Settings →
   Connectors → Add custom connector**. Name it **Backstage**: Claude may
   suggest another name.
2. Press **Connect**. A Backstage page says which app is asking and where the
   access goes; press **Continue with Google** and pick the account you use in
   Studio.
3. Open the remote site with Studio and sign in there too.
4. Start a new chat and ask for a change, for example "Using Backstage, fade the
   title in over half a second".

The toolbar gets an agent button once one has connected; **Disconnect** in its
popover stops it reaching this tab. Edits arrive as a preview that you **Apply**
or **Discard**, exactly as with the
[local dev server](./dev-server.md#connect-claude-code). Apply or discard it
before you save a version: a preview isn't saved with it. The agent can't apply,
save or publish.

The agent can also ask for a
[screenshot of the page](./dev-server.md#connect-claude-code), so it receives
what your page shows. The server passes it on without storing or logging it; the
agent's own provider handles it like the rest of your chat.

With several tabs open, the agent works in the one you focused last, and can
switch with its `listSessions` and `useSession` tools. When you're developing
locally with the dev server's own MCP turned on, the tab uses that instead.

### Connect Claude for a whole organisation

On a Claude Team or Enterprise plan, an owner can turn on Claude's
[auto-connect](https://support.claude.com/en/articles/15537633-auto-connect-your-organization-s-apps-to-claude)
for the Backstage connector, so members don't press **Connect** or see a consent
page. It needs an owner of the Claude organisation and whoever holds the
server's root key (on the hosted server, that's Unseen):

1. In Claude, open **Organization settings → Connectors**, pick **Backstage**
   (add it first as a custom connector, with the URL above) and press **Set up**
   next to **Auto-connect**.
2. Choose **Claude-issued** and copy the **Issuer URL**. Leave the tenant ID
   empty.
3. Trust that issuer for your account on the Backstage server:

   ```sh
   export BACKSTAGE_VERSIONS_ROOT_KEY=…
   backstage-versions account issuer add <account> <issuer URL> --server <url>
   ```

4. Back in Claude, press **Test connection**, choose who gets it and save. The
   person testing has to have signed in to Studio in the last 30 days.

Claude then connects each member whose Claude email is the one they sign in to
Studio with, if they signed in to Studio in the last 30 days. Anyone else sees
Claude's usual **Connect** button until they sign in to Studio. Once matched,
they stay matched. Access it gives reaches that account's sites only and is
renewed hourly, so removing someone from the Claude organisation, or
`account issuer remove`, takes effect within the hour.
[Removing them from the Backstage account](#remove-someone-from-an-account) ends
it at once.

If an email address passes to someone new, a different Claude account using it
is refused until its holder signs in to Studio, and is then that person. When
you hand an address on, also run this, because Backstage can't tell on its own
if the last holder never used auto-connect and signed in to Studio within the
last 30 days:

```sh
backstage-versions account issuer reset <account> <email> --server <url>
```

It makes auto-connect wait for a new Studio sign-in with that address. Access
already given ends within the hour.

### Remove someone from an account

When someone leaves, whoever holds the server's root key takes them out of the
account (on the hosted server, that's Unseen). List who is in it, with their
person ids, then remove one:

```sh
export BACKSTAGE_VERSIONS_ROOT_KEY=…
backstage-versions account member list <account> --server <url>
backstage-versions account member remove <account> <email or person id> --server <url>
```

Removing someone takes their membership away and ends their Studio sessions for
the account's sites: tabs they have open are disconnected and their sessions
can't be used again. Any agent they connected, including through Claude's
auto-connect, stops reaching the account's sites on its next request. Other
accounts they belong to aren't touched. Versions they saved keep their name.

**They can sign in again.** While their Workspace domain is listed for the
account, a Google sign-in with it makes them a member again, and their old
sessions stay ended. The command says when that is so. To close the door, run
`account domain remove <account> <domain>` too. That also stops everyone else
from that domain joining, so it fits an account whose people come from a domain
you no longer trust, not one departure. Backstage has no block list for single
people yet.

An email address can belong to more than one person (when a Workspace gives it
to someone new). If an email matches several, `member remove` removes nobody and
lists them: run it again with the person id of the one you mean.

## 3. What reviewers see

On the remote site the toolbar has two extra buttons.

**Save version** opens a popover: your name (asked once, unless you're signed
in), a version name and an optional note. It tells you how many props changed
and across how many objects, compared with this build. Saving makes the version
visible to everyone with the site's key. If several projects changed, each gets
its own version.

**Versions** opens a panel in the details pane's slot, so the page doesn't
resize. Each row shows the name, a **Merged** badge once a developer has taken
it, who saved it, when, and how many changes it holds. Per row:

- **Preview** loads the version into a read-only copy. Your own edits are kept
  and come back when you press **Exit preview** in the bar at the top. **Edit
  from this version** makes it your working state instead; save it again as a
  new version when you're done.
- **Rename** edits the name inline. Signed in without a key, you see **Rename**
  and **Delete** only on [your own versions](#sign-in-instead-of-a-key).
- **Delete** asks inline, then shows a **Deleted…** toast with **Undo**. Deleted
  versions can be restored for 30 days.

The panel refreshes when it opens, when the window regains focus and every 30
seconds while open.

### Ask for a version to be published

**Request publish** on a version asks the developers to put it on the site, with
an optional note. You can ask for anyone's version. The row then shows
**Requested**, who asked and the note, to everyone with access. **Withdraw
request** takes it back; signed in without a key, only your own.

The badge says what became of it:

- **Merged**, "Waiting for a deploy": a developer took it into the project.
- **Live**: the site you're looking at has it.
- **Dismissed**: turned down. You can ask again.

Studio tells the person who asked, and whoever saved the version, once it's
live. It shows when you next open the site in the same browser, or in any
browser if you're signed in. Merging and dismissing only change the badge.

## 4. What developers see in dev mode

In `'dev'` mode the same panel adds:

- An **Open / Merged / Dismissed** filter.
- **Based on**: the revision of the build the reviewer started from, and how far
  your local state has moved on ("3 revs behind local", or "older build").
- **Changes**: "9 props · 3 conflicts", or "merges cleanly", worked out against
  your local state.
- **JSON** to download the version's state, and **Merge…**.

**Merge…** opens a full-screen dialog that compares three states, each with its
own colour:

- **Remote**: what the reviewer saved.
- **Local**: your current state in this browser.
- **Published**: the state the remote build was deployed with, the common
  starting point of the other two.

On the left is a tree of changed sheets, objects and props, with a dot on
anything unresolved. The table lists each change in its Published, Remote and
Local forms, and a **Use** column for your choice. Changes only one side made
are picked for you. Where both sides changed the same thing differently you have
a **conflict**, which starts unresolved. Use the **All / Conflicts /
Unresolved** tabs to focus, and **Accept theirs**, **Accept mine** or **Restore
auto-merge** to decide many rows at once. Select a row for detail: keyframes and
tracks show as a timeline per side, other changes field by field.

When nothing is unresolved the footer enables:

- **Apply to browser state** puts the merged result into Studio in this browser
  only. It is one undo step.
- **Apply & save to project** applies it, then writes the project file through
  the dev server, and marks the version **Merged** on the versions server so
  reviewers can see it was taken. It needs a running dev server; if the file
  can't be saved or downloaded the version isn't marked merged.
- **Download merged JSON** gives you the result as a file.

After saving, review the diff in git, commit and deploy as usual.

### Publish requests

When someone [asks for a version](#ask-for-a-version-to-be-published), every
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
- **Reopen**, in the version's menu, puts back one that was merged or dismissed.

A note on **Accept theirs**: for a change that exists only in your local state,
it reverts that change to the published value, so use it deliberately.

### Versions on this computer

With the dev server running you can also keep versions
[on this computer](./dev-server.md#versions-on-this-computer), where only you
see them. In dev mode the panel then has two groups, **On this computer** and
**Remote**, and **Save version** asks where to save. It starts on **Remote** and
remembers your last choice.

**Share…**, in the menu of a version on this computer, moves it to the versions
server, where everyone on the site can see it. If the upload fails, yours stays
where it is.

On the deployed site versions only go to the versions server.

## Run the versions server

You only need this to host your own server instead of Unseen's.

The versions server is **AGPL-3.0**, like Studio. It lives in this repo at
`packages/server` and isn't published to npm yet, so for now you run it from a
checkout. It's a single web-standard `Request` → `Response` handler with two
ready-made hosts: a Node server and a Cloudflare Worker.

### On Node

Build the package in a checkout (`yarn cli build`); its `backstage-versions` bin
(`dist/cli.js`) is the CLI used throughout this page. It keeps data as JSON
files in a folder, which suits one server process:

```sh
# Serve on http://127.0.0.1:4719/v1 (default data folder: ./versions-data)
backstage-versions serve --data ./versions-data --port 4719

# In another terminal: create an account (prints its admin key once)
backstage-versions account create acme --data ./versions-data
```

Put the printed `bs_admin_…` key in `BACKSTAGE_VERSIONS_ADMIN_KEY`, then create
a site and an access key against the running server:

```sh
export BACKSTAGE_VERSIONS_ADMIN_KEY=bs_admin_…
backstage-versions site create acme-website --name "Acme website" --server http://127.0.0.1:4719/v1
backstage-versions key create acme-website --name "Reviewers" --server http://127.0.0.1:4719/v1
```

The last command prints the `bs_site_…` key once. Put it behind HTTPS before
exposing the server (any reverse proxy will do).

### On Cloudflare Workers

The same server runs as a Worker, with a D1 database for accounts, sites, keys
and the version index, and an R2 bucket for each version's state. The config is
`packages/server/wrangler.toml`, which holds the values of Unseen's own server.
Put in yours: the Worker name, `account_id`, and the database and bucket names.

The file also sets up signing in with Google and connecting agents. For versions
only, remove `PUBLIC_ORIGIN`, `GOOGLE_CLIENT_ID`, and the Durable Object,
`[[migrations]]` and KV sections. To keep them, set both to your own, put the id
from `wrangler kv namespace create` in the KV section, and add the secret with
`wrangler secret put GOOGLE_CLIENT_SECRET`.

Then, from `packages/server` (to update a server you already run, only
`wrangler d1 migrations apply DB --remote`, then `wrangler deploy`):

```sh
wrangler d1 create backstage-versions            # paste the database_id into wrangler.toml
wrangler r2 bucket create backstage-versions
wrangler d1 migrations apply DB --remote
wrangler secret put BACKSTAGE_VERSIONS_ROOT_KEY  # a long random secret you keep
wrangler secret put BACKSTAGE_VERSIONS_KEY_SECRET  # another one, kept for good
wrangler deploy
```

The root key can only create accounts. Use it once to create yours, then keep
the admin key it gives you:

```sh
export BACKSTAGE_VERSIONS_SERVER=https://<your-worker>/v1
export BACKSTAGE_VERSIONS_ROOT_KEY=…
backstage-versions account create acme              # prints the admin key
```

### The admin page

Open the server's root URL (the Worker's URL, or `http://127.0.0.1:4719/` for
`serve`) and sign in with the admin key. From there you can create sites, edit
their allowed origins, turn agents on, end people's Studio sign-ins, show, copy
or rotate each site's default key, copy the `studio.initialize` snippet, the
`.env.local` line and the reviewer link, look through each site's projects and
versions (delete and restore), and manage named keys. The key is kept for the
browser tab only.

`BACKSTAGE_VERSIONS_KEY_SECRET` encrypts the default keys so the page can show
them again; only hashes of other keys are stored. Keep it for good: if it
changes, rotate each site's default key to get a readable one.

The CLI does the same from a terminal:

```sh
export BACKSTAGE_VERSIONS_ADMIN_KEY=bs_admin_…
backstage-versions site create acme-website --name "Acme website"  # prints the default key
backstage-versions key default acme-website [--rotate]
backstage-versions key create acme-website --name "Reviewers"
```

Keys are read from environment variables, never flags, so they stay out of your
shell history. Named keys are stored as hashes only, so a lost one can't be
shown again; make a new one and revoke the old one with
`key revoke <site> <keyId>`. You can restrict a site to certain page origins
with `site update <id> --origins <a,b>`. Rate limiting is left to your
deployment (a Cloudflare rate-limiting rule on the Worker's route works well).

On the Workers Free plan each request gets 10 ms of CPU. Fetching a version is
cheap at any size, but saving one costs roughly 6–7 ms per MB of request (the
request carries the edited state and the build's state), so saves above about
1.5 MB would hit the limit. Set the var `BACKSTAGE_VERSIONS_MAX_BODY_BYTES` to
`1500000` on Free so those saves fail with a clear "too large" error, or use
Workers Paid (30 s of CPU).

To try the Worker locally, copy `.dev.vars.example` to `.dev.vars`, run
`yarn cf:migrate:local`, then `yarn cf:dev` (port 8787).

## Use your own backend

`httpVersionsProvider()` is one implementation of the `RemoteVersionsProvider`
interface, which Studio uses for everything. To keep versions somewhere else (a
CMS, Supabase, Firebase), implement it yourself and pass it as `provider`: it
has `list`, `get`, `save`, `update`, `remove`, `restore` and `checkAccess`, plus
an optional `accessKey` if it needs a key, and an optional `requests` for
[publish requests](#ask-for-a-version-to-be-published). (`signIn` is optional
too, and only the Backstage server provides it.) The types
(`RemoteVersionsProvider`, `RemoteVersionsOption` and friends) are exported from
`@unseenco/backstage/studio`.
