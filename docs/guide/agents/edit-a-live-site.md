---
title: Editing a live site
order: 4
hidden: true
---

# Editing a live site

Ask Claude for a change and watch it appear on a deployed site you have open in
your browser. You install nothing and need no code. The change is a preview that
you apply or discard: [what an agent can do](./what-agents-can-do.md). For your
own dev server, see [Editing Studio on your machine](./edit-on-your-machine.md).

## What you need

- A site with Studio where you can
  [sign in](../ship/versions-setup.md#sign-in-instead-of-a-key) with your Google
  Workspace account. An access key isn't enough.
- **Agents turned on** for that site. They're off by default.

A developer [sets up the site](../ship/versions-setup.md), with `remoteVersions`
in `mode: 'remote'`. Whoever runs it turns agents on, on the
[admin page](../ship/versions-server.md#the-admin-page) or with:

```sh
backstage-versions site update <site> --agents on
```

## Connect an AI agent

You connect once. Once you're signed in on a site with agents turned on, the
toolbar shows **Connect Claude** with these steps, until an agent first reaches
your tab or you press **Don't show again**.

1. In your agent, add a custom connector (a remote MCP server) with the URL
   `https://backstage.unseen.co/v1/mcp`. In Claude that's **Settings →
   Connectors → Add custom connector**. Name it **Backstage**: Claude may
   suggest another name.
2. Press **Connect**. A Backstage page says which app is asking and where the
   access goes; press **Continue with Google** and pick the account you use in
   Studio.
3. Open the site with Studio and sign in there too. Keep the tab open.
4. Start a new chat and ask for a change, for example "Using Backstage, fade the
   title in over half a second".

If your organisation has added Backstage to Claude without
[auto-connect](#connect-claude-for-a-whole-organisation), you still connect it
yourself: open [your connectors](https://claude.ai/customize/connectors/yours),
find **Backstage** and press **Connect**.

If you've already connected Claude with this account, or your organisation has
auto-connect, the toolbar button says **Ask Claude** and takes you straight to a
new chat.

Other agents that support remote MCP connectors with sign-in should work with
the same URL, but **only Claude has been tested**. On your own
[versions server](../ship/versions-server.md#on-cloudflare-workers), the URL is
`https://<your-worker>/v1/mcp`.

## While it works

The toolbar gets an agent button once an agent has reached your tab. Edits
arrive as a preview that you **Apply** or **Discard**. Apply or discard it
before you save a version: a preview isn't saved with it.

With several tabs open, the agent works in the one you focused last, and can
pick another. It only ever reaches your own tabs, never a colleague's. When
you're developing locally with the dev server's MCP on, the tab uses that
instead.

## Stop an agent

| To stop it                          | Do                                                                                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| reaching this tab, until you reload | **Disconnect** in the agent button's popover                                                                                            |
| reaching a site                     | sign out of Studio there                                                                                                                |
| using Backstage at all              | disconnect or remove the connector in your agent's settings                                                                             |
| on a whole site                     | the site owner turns agents off, which disconnects open tabs at once                                                                    |
| for someone who has left            | [remove them from the account](../ship/versions-server.md#remove-someone-from-an-account): their agent loses access on its next request |

## What's recorded, and limits

The server keeps a log of each agent call: when, who, which site, which tool and
whether it worked. It never records what was asked for or returned. There's no
page that shows the log yet.

While a tab is connected, the server holds its page address (without the query
or `#` part), title and project names. It passes screenshots and project data on
to your agent without logging them; the agent's provider handles them like the
rest of your chat.

| Limit                    | Value | If you hit it                                                                            |
| ------------------------ | ----- | ---------------------------------------------------------------------------------------- |
| Calls a minute, a person | 120   | the agent is told to wait and try again                                                  |
| Calls a minute, a site   | 300   | the same                                                                                 |
| Time for a tab to answer | 20 s  | the call fails, though it may still have run: the agent should check before repeating it |

## Connect Claude for a whole organisation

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
[Removing them from the Backstage account](../ship/versions-server.md#remove-someone-from-an-account)
ends it at once.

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
