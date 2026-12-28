---
title: Editing Studio on your machine
order: 3
---

# Editing Studio on your machine

Ask an agent for a change and watch it appear in the Studio tab you have open on
your dev server. The [dev server](../ship/dev-server.md) connects the two, over
MCP. [What an agent can do](./what-agents-can-do.md) covers the changes
themselves.

## Connect Claude Code

MCP is off until you turn it on. With the Vite plugin:

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { backstageDevServer } from '@unseenco/backstage/dev-server/vite'

export default defineConfig({
  plugins: [backstageDevServer({ mcp: true })],
})
```

With the standalone server, run `npx backstage dev --mcp`. With the middleware
(Next.js, Express), pass `mcp: true` in its options.

Then:

1. Start the dev server. If Claude Code doesn't have it yet, it asks in the
   terminal whether to add it: answer `y` and press Enter.
2. Start a new Claude Code session.
3. Open your page with Studio.
4. Ask for a change, for example "fade the title in over half a second".

The server is saved as `backstage-local` in your own Claude Code settings, for
this repository only. Run `npx backstage agents` too: it installs the
`backstage-studio` [skill](./writing-code.md#skills), which tells Claude how to
use the tools.

### Add it yourself

If you answer `n`, the server doesn't ask again in that project. Without a
terminal to ask in (a script or an agent started the server), it prints a
command instead:

```sh
npx backstage mcp add --config /path/to/backstage.config.json --url http://localhost:5173/__backstage/mcp
```

`--url` is the address the server prints; leave it out for the standalone server
on its default port. Both this and answering `y` run `claude mcp add` for you.
If the `claude` command isn't on your PATH, the full `claude mcp add` command is
printed. With the middleware, nothing is printed, so run it yourself.

Git worktrees share one entry with their main checkout, so Claude Code edits the
server you switched to last. Only the `backstage-local` entry is ever changed,
and if adding fails, the old one is put back.

### HTTPS

Over HTTPS (Vite's `server.https`), Claude Code connects only if it trusts the
certificate, so the server explains that instead of asking. For a self-signed or
mkcert certificate, set `NODE_EXTRA_CA_CERTS` to the certificate authority's
file where you start Claude Code, then run the command it prints.

## Other agents

The endpoint is plain MCP over streamable HTTP, so other clients should work.
**Only Claude has been tested.** Give your client:

- the URL, such as `http://localhost:5173/__backstage/mcp` (Vite) or
  `http://127.0.0.1:4718/__backstage/mcp` (standalone);
- the header `Authorization: Bearer <token>`, with the token from
  `.backstage/mcp-token`.

## The token

The token is made the first time MCP is on, and kept in `.backstage/mcp-token`
next to `backstage.config.json`. The folder gets its own `.gitignore`, so it
isn't committed. Set `BACKSTAGE_MCP_TOKEN` to use your own. The endpoint only
takes requests with that token and without a browser `Origin`, so web pages
can't call it.

## In Studio

Once an agent has reached the tab, the toolbar has an agent button. Its popover
has **Disconnect**, which stops the agent reading or editing this tab, and
**Reconnect**. Disconnecting lasts until you reload the page.

<Shot name="connect-agent" alt="The agent button's popover in Studio's toolbar: the agent is connected to this tab, with a Disconnect button" />

If a dev server that had MCP on stops answering, the button reads **Agent
disconnected**. Start the server again on the same port and press **Check
again**, or **Hide** to put the button away.

With several tabs open, the agent works in the one you focused last, and can
pick another with its `listSessions` and `useSession` tools. With MCP off,
Studio shows no agent button.

## Troubleshooting

| You see                                                                                   | Do                                                                                                                                                               |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude shows `backstage-local` as failed to connect                                       | Start the dev server, with MCP on.                                                                                                                               |
| "Claude Code has an old token for this server" (for example after deleting `.backstage/`) | Answer `y`, or run `npx backstage mcp add`.                                                                                                                      |
| "Claude Code is set up for a Backstage server at …, but this one is at …"                 | The port changed, or another server took it. Restart on the old port, or switch Claude Code to this server.                                                      |
| "Missing or wrong MCP token"                                                              | Run `npx backstage mcp add`, or fix your client's header.                                                                                                        |
| `mcp add` says "no MCP token here yet"                                                    | Start the dev server with MCP on first, and pass `--config` if you're in another folder.                                                                         |
| "The MCP endpoint is off."                                                                | Turn MCP on and restart the server.                                                                                                                              |
| "Browsers may not call the MCP endpoint."                                                 | The request had an `Origin` header. Call it from an MCP client, not a web page.                                                                                  |
| "Host not allowed"                                                                        | See [Security](../ship/dev-server.md#security).                                                                                                                  |
| "No Studio tab is connected"                                                              | Open the page with Studio, and check the agent isn't disconnected there. Studio has to have [found the dev server](../ship/dev-server.md#_2-run-the-dev-server). |
| "The Studio tab didn't answer within 20 s", or `PAGE_NOT_VISIBLE`                         | Bring the tab into view.                                                                                                                                         |
