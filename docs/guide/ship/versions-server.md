---
title: Running a versions server
order: 7
hidden: true
---

# Running a versions server

The versions server stores [remote versions](./versions-setup.md) and publish
requests. On Cloudflare it can also sign people in with Google and connect AI
agents to open Studio tabs. Unseen hosts one, so you only need this page to run
your own, or to manage accounts and sites.

## Run the versions server

The server is **AGPL-3.0**, like Studio. It lives in the Backstage repo at
`packages/server` and isn't published to npm yet, so you run it from a checkout.
It's a single web-standard `Request` → `Response` handler with two ready-made
hosts: a Node server and a Cloudflare Worker.

### On Node

Build the package in a checkout (`yarn cli build`). Its `backstage-versions` bin
(`packages/server/dist/cli.js`) is the command used throughout this page
([all commands](#backstage-versions-help)). It keeps data as JSON files in a
folder, which suits one server process. It has access keys only: no sign-in and
no agents.

```sh
# Serve on http://127.0.0.1:4719/v1 (default data folder: ./versions-data)
backstage-versions serve --data ./versions-data --port 4719

# In another terminal: create an account (prints its admin key once)
backstage-versions account create acme --name "Acme" --data ./versions-data
```

`serve` listens on `127.0.0.1`; `--host` changes that. Set
`BACKSTAGE_VERSIONS_KEY_SECRET` (a long random secret) before starting it, so
each new site gets a default key.

Put the printed `bs_admin_…` key in `BACKSTAGE_VERSIONS_ADMIN_KEY`, then create
a site and an access key against the running server:

```sh
export BACKSTAGE_VERSIONS_ADMIN_KEY=bs_admin_…
export BACKSTAGE_VERSIONS_SERVER=http://127.0.0.1:4719/v1
backstage-versions site create acme-website --name "Acme website"
backstage-versions key create acme-website --name "Reviewers"
```

The last command prints the `bs_site_…` key once. Put the server behind HTTPS
before exposing it (any reverse proxy will do).

### On Cloudflare Workers

The same server runs as a Worker, with a D1 database for accounts, sites, keys
and the version index, and an R2 bucket for each version's state. The config is
`packages/server/wrangler.toml`, which holds the values of Unseen's own server.
Put in yours: the Worker name, `account_id`, and the database and bucket names.

The file also sets up signing in with Google and connecting agents. For versions
only, remove `PUBLIC_ORIGIN`, `GOOGLE_CLIENT_ID`, and the Durable Object,
`[[migrations]]` and KV sections. To keep them, see
[Google sign-in and agents](#google-sign-in-and-agents).

Then, from `packages/server`:

```sh
wrangler d1 create backstage-versions            # paste the database_id into wrangler.toml
wrangler r2 bucket create backstage-versions
wrangler d1 migrations apply DB --remote
wrangler secret put BACKSTAGE_VERSIONS_ROOT_KEY  # a long random secret you keep
wrangler secret put BACKSTAGE_VERSIONS_KEY_SECRET  # another one, kept for good
wrangler deploy
```

To update a server you already run, only
`wrangler d1 migrations apply DB --remote`, then `wrangler deploy`.

The root key creates accounts and manages who belongs to them. Use it to create
yours, then keep the admin key it gives you:

```sh
export BACKSTAGE_VERSIONS_SERVER=https://<your-worker>/v1
export BACKSTAGE_VERSIONS_ROOT_KEY=…
backstage-versions account create acme --name "Acme"   # prints the admin key
```

To try the Worker locally, copy `.dev.vars.example` to `.dev.vars`, run
`yarn cf:migrate:local`, then `yarn cf:dev` (port 8787).

### Google sign-in and agents

Both are Worker-only.

1. Create a Google OAuth client of type **Web application** with these redirect
   URIs: `<PUBLIC_ORIGIN>/oauth/callback` (the agent connector) and
   `<the Worker's origin>/v1/sign-in/callback` (Studio's sign-in pop-up).
2. Set `PUBLIC_ORIGIN` (the origin people and agents use) and `GOOGLE_CLIENT_ID`
   to your own, and add the secret with
   `wrangler secret put GOOGLE_CLIENT_SECRET`.
3. Run `wrangler kv namespace create <name>` and put the id in the KV section.
4. List who may sign in with `account domain add` (below), and turn agents on
   per site with `site update <id> --agents on`.

The connector URL an agent is given is `<PUBLIC_ORIGIN>/v1/mcp`. If
`PUBLIC_ORIGIN` is a proxy in front of the Worker, it has to pass on `/v1/*`,
`/oauth/*` and `/.well-known/*`. What people do with it:
[Editing a live site](../agents/edit-a-live-site.md).

### Settings

The `serve` command and the Worker read these. In the Worker, keys and secrets
are Wrangler secrets and the rest are `[vars]`.

| Variable                            | Where  | Does                                                                                      |
| ----------------------------------- | ------ | ----------------------------------------------------------------------------------------- |
| `BACKSTAGE_VERSIONS_ROOT_KEY`       | both   | Creates accounts over HTTP and manages their domains, members and issuers.                |
| `BACKSTAGE_VERSIONS_KEY_SECRET`     | both   | Gives each new site a default key that the admin page can show again. Keep it for good.   |
| `BACKSTAGE_VERSIONS_BASE_PATH`      | Worker | Path the server is mounted under, before `/v1`. Default: none. Leave it empty for agents. |
| `BACKSTAGE_VERSIONS_MAX_BODY_BYTES` | Worker | Largest request. Default: 32 MiB.                                                         |
| `PUBLIC_ORIGIN`                     | Worker | Origin of the agent connector. Needed for agents.                                         |
| `GOOGLE_CLIENT_ID`                  | Worker | Google sign-in.                                                                           |
| `GOOGLE_CLIENT_SECRET`              | Worker | Its secret.                                                                               |
| `STUDIO_SIGN_IN_REDIRECT_URI`       | Worker | Another registered redirect URI for Studio's pop-up, instead of `…/v1/sign-in/callback`.  |
| `RELAY_PERSON_LIMIT_PER_MINUTE`     | Worker | Agent calls a person may make a minute. Default: 120.                                     |
| `RELAY_SITE_LIMIT_PER_MINUTE`       | Worker | Agent calls a site may take a minute. Default: 300.                                       |
| `RELAY_CALL_TIMEOUT_MS`             | Worker | How long an agent's call waits for the tab. Default and most: 20000.                      |

The command line reads `BACKSTAGE_VERSIONS_SERVER` (instead of `--server`),
`BACKSTAGE_VERSIONS_ROOT_KEY` and `BACKSTAGE_VERSIONS_ADMIN_KEY`.

Only agent calls are rate limited. For the versions API, add a rule in front of
the server (a Cloudflare rate-limiting rule on the Worker's route works well).

On the Workers Free plan each request gets 10 ms of CPU. Fetching a version is
cheap at any size, but saving one costs roughly 6–7 ms per MB of request (the
request carries the edited state and the build's state), so saves above about
1.5 MB would hit the limit. Set `BACKSTAGE_VERSIONS_MAX_BODY_BYTES` to `1500000`
on Free so those saves fail with a clear "too large" error, or use Workers Paid
(30 s of CPU).

## Manage accounts and sites

An **account** is a team. It has **sites**, and each site has its access keys.

### The admin page

Open the server's root URL (the Worker's URL, or `http://127.0.0.1:4719/` for
`serve`) and sign in with the admin key. From there you can create sites, edit
their allowed origins, turn agents on, end people's Studio sign-ins, show, copy
or rotate each site's default key, copy the `studio.initialize` snippet, the
`.env.local` line and the reviewer link, look through each site's projects and
versions (delete and restore), and manage named keys. The key is kept for the
browser tab only.

`BACKSTAGE_VERSIONS_KEY_SECRET` encrypts the default keys so the page can show
them again; only hashes of other keys are stored. If the secret changes, rotate
each site's default key to get a readable one.

### From a terminal

The same, with `--server <url>` or `BACKSTAGE_VERSIONS_SERVER` set. Keys are
read from environment variables, never flags, so they stay out of your shell
history.

With the **admin key** (`BACKSTAGE_VERSIONS_ADMIN_KEY`):

| Command                                     | Does                                                         |
| ------------------------------------------- | ------------------------------------------------------------ |
| `site list`                                 | Lists the account's sites.                                   |
| `site create <id> [--name] [--origins a,b]` | Creates a site, and prints its default key if there is one.  |
| `site update <id> [--name] [--origins a,b]` | Renames it or sets its allowed origins (`none` clears them). |
| `site update <id> --agents on\|off`         | Lets agents reach the site's open Studio tabs.               |
| `key default <site> [--rotate]`             | Prints the default key; `--rotate` replaces it.              |
| `key create <site> --name <name>`           | A named key, printed once.                                   |
| `key list <site>`                           | Lists a site's keys.                                         |
| `key revoke <site> <keyId>`                 | Stops one. A lost key can't be shown again, so make another. |

With the **root key** (`BACKSTAGE_VERSIONS_ROOT_KEY`):

| Command                                        | Does                                                              |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| `account create <id> [--name <name>]`          | Creates an account and prints its admin key.                      |
| `account domain add\|list\|remove <account> …` | The Google Workspace domains whose people are members.            |
| `account member list\|remove <account> …`      | Who is in the account; take someone out.                          |
| `account issuer add\|list\|remove <account> …` | For Claude's organisation auto-connect (the URL Claude shows).    |
| `account issuer reset <account> <email>`       | An address changed hands: wait until it signs in to Studio again. |

## Remove someone from an account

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

## Use your own backend

`httpVersionsProvider()` is one implementation of the `RemoteVersionsProvider`
interface, which Studio uses for everything. To keep versions somewhere else (a
CMS, Supabase, Firebase), implement it yourself and pass it as `provider`. It
has:

- `site`, `list`, `get`, `save`, `update`, `remove`, `restore` and
  `checkAccess`. `remove` is a soft delete that `restore` undoes.
- An optional `accessKey`, if it needs a key.
- An optional `requests` (`list`, `create`, `withdraw`), for
  [publish requests](./reviewing.md#ask-for-a-version-to-be-published). Without
  it there's no **Request publish** button.
- An optional `signIn`, which only the Backstage server provides.
- An optional `inBrowser`, for versions only this browser sees: Studio words the
  panel that way and asks for no name.

Report failures by throwing `RemoteVersionsError(code, message, status?)`, so
Studio can react:

| Code           | Throw it when                                       | Studio                                   |
| -------------- | --------------------------------------------------- | ---------------------------------------- |
| `no-key`       | There's no key yet.                                 | Asks for one, then tries again.          |
| `unauthorized` | The key or session is wrong, revoked or expired.    | Drops it, asks again.                    |
| `forbidden`    | They may not do this (someone else's version, say). | Shows your message.                      |
| `conflict`     | `update` had a `fromStatus` that no longer matches. | Shows your message and reloads the list. |
| `not-found`    | No such version.                                    | Shows your message.                      |
| `too-large`    | The version is over your limit.                     | Shows your message.                      |
| `bad-request`  | The input is invalid.                               | Shows your message.                      |
| `server`       | Your backend failed.                                | Shows your message.                      |
| `network`      | It couldn't be reached.                             | Shows your message.                      |

`RemoteVersionsError` and the types (`RemoteVersionsProvider`,
`RemoteVersionsOption` and friends) are exported from
`@unseenco/backstage/studio` ([Studio API](/api/backstage-studio)).

## `backstage-versions --help`

<!-- sync:cli-backstage-versions -->

```text
backstage-versions: the Backstage versions server

Usage:
  backstage-versions serve [--data <dir>] [--port <n>] [--host <host>]
      Serves the API with filesystem storage in <dir> (default ./versions-data).
      BACKSTAGE_VERSIONS_ROOT_KEY, when set, may create accounts over HTTP.
      BACKSTAGE_VERSIONS_KEY_SECRET, when set, gives each new site a default
      key the admin page (at the server's root) can show again.

  backstage-versions account create <id> [--name <name>] [--data <dir>]
      Creates an account directly in <dir> and prints its first admin key.
      Use the admin key with the /v1/admin API to create sites and keys.

Against a running server (any deployment, e.g. the Cloudflare Worker):
  --server <url>  the API base ending in /v1 (or BACKSTAGE_VERSIONS_SERVER)

  backstage-versions account create <id> [--name <name>] --server <url>
      Creates an account and prints its first admin key. Needs the root key
      in BACKSTAGE_VERSIONS_ROOT_KEY.

  Needing the root key too (people sign in with Google; an account's members
  are the people of its Workspace domains, Google's hd claim):
  backstage-versions account domain add <account> <domain>
  backstage-versions account domain list <account>
  backstage-versions account domain remove <account> <domain>

  backstage-versions account member list <account>
      Who is in the account, with their person ids.
  backstage-versions account member remove <account> <email|personId>
      Takes someone out of the account and ends their Studio sessions for its
      sites; connector tokens stop working for it at once. They can sign in
      again while their domain is listed. An email shared by several people
      removes nobody: pick one by person id from `member list`.

  And to let Claude's organisation auto-connect sign those people in (the
  issuer URL is the one Claude shows when an owner sets it up):
  backstage-versions account issuer add <account> <issuer>
  backstage-versions account issuer list <account>
  backstage-versions account issuer remove <account> <issuer>
  backstage-versions account issuer reset <account> <email>
      For an address that changed hands: auto-connect waits until someone
      signs in to Studio with it again.

  Needing an admin key in BACKSTAGE_VERSIONS_ADMIN_KEY:
  backstage-versions site list
  backstage-versions site create <id> [--name <name>] [--origins <a,b>]
      Prints the site's default key when the server has a key secret.
  backstage-versions site update <id> [--name <name>] [--origins <a,b|none>]
      [--agents on|off]  lets AI agents reach the site's open Studio tabs
  backstage-versions key default <site> [--rotate]
      Prints the site's default key (--rotate: replace it; the old one stops).
  backstage-versions key list <site>
  backstage-versions key create <site> --name <name>
      Prints the new site key (bs_site_…) once.
  backstage-versions key revoke <site> <keyId>
```

<!-- /sync -->
