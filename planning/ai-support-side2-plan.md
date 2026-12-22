# AI support, side 2: Claude editing Studio over MCP

Revised 2026-12-21: MCP first. The in-Studio chat (the earlier plan) is parked; see "Parked" at the end. Background is in `planning/ai-support.md`; side 1 is merged to local main.

**Goal.** A person talks to their own Claude (Claude Code, Claude Desktop or claude.ai) and Claude edits a Backstage project through an MCP server: "increase the strength of the lighting on project X". The edit shows up in Studio as a preview the person applies or discards, then it travels the usual way: Save version on the remote site, then a developer loads it.

- **Proof of concept:** local, Claude Code or Claude Desktop, the playground.
- **Long-term:** an Unseen designer opens a remote site (a staging build with Studio), and Claude, already connected to Unseen's hosted Backstage connector, edits it.
- **Unchanged:** the developer still pulls the saved version into the repo. Claude doesn't replace that step.

## Is the long-term flow possible?

Yes, with today's pieces.

- Claude supports remote MCP servers as custom connectors with OAuth (claude.ai, Desktop and mobile, Claude Code). On Team and Enterprise an owner adds the connector once for the organisation, and each person signs in to it once. Calls come from Anthropic's servers, so the server must be public: the versions Worker is.
- Cloudflare Workers can host a remote MCP server with an OAuth provider (`@cloudflare/workers-oauth-provider`, the Agents SDK's `McpAgent`), and Durable Objects can hold the live connection to an open Studio tab.
- What's missing is ours: an action layer, a relay to the Studio tab, per-person identity on the Worker, and Studio's side of the connection.

## Decisions (settled by Ash, 2026-12-21)

1. **Identity: per-person sign-in, for the connector and for Studio** (Studio added 2026-12-21). Both sign in with Google, `unseen.co` accounts for now, and an agent only ever sees and edits its own person's tabs. This changes the remote versions rule "no per-user auth": Studio asks people to sign in instead of asking for the shared site key. The key stays as a fallback ("Use a key instead") for people without an account and for local dev; it can save versions but can't connect an agent.
2. **Live first, headless later.** Claude edits the open Studio tab, so the person sees the change at once. Saving a version without a tab open comes later (needs the schema manifest, phase 6).
3. **Claude plan: Team.** An owner adds the connector once for the organisation; each person signs in to it once.
4. **Saving: a `saveVersion` tool**, allowed only for edits the person has applied. The Studio button stays.
5. **No auto-apply.** Every batch is a preview the person applies or discards.

6. **One general Backstage Worker** (settled 2026-12-21). The versions Worker becomes the Backstage server: versions, MCP, sign-in, the admin page and later APIs. Rename the Worker and the package (`packages/server` → e.g. `packages/server`) before phase 4. The relay and sign-in sit behind interfaces, as storage does, so a self-hosted Node server still serves versions without MCP. Docs and playground stay on the static Netlify site.

## URLs

Agreed 2026-12-21. `unseen.co` DNS stays at GoDaddy, so Cloudflare can't serve `backstage.unseen.co` directly; Netlify does.

| URL | Served by | For |
| --- | --- | --- |
| `backstage.unseen.co/` | Netlify | Home page (replaces the link page `devEnv/build-site.ts` writes today) |
| `backstage.unseen.co/docs/`, `/playground/`, `/llms.txt` | Netlify | As today |
| `backstage.unseen.co/v1/*`, `/oauth/*`, `/.well-known/oauth-*` | Netlify proxy rewrite (`status = 200`) to the Worker | People and Claude: the connector URL is `https://backstage.unseen.co/v1/mcp` |
| The Worker's own host (`*.workers.dev`, or a later Cloudflare domain) | Cloudflare | Studio: version saves and the relay WebSocket; the admin page |

- **Why the split:** the connector URL is registered once for the whole Claude organisation, so it should be on `unseen.co` and never change; the proxy lets the Worker move behind it. Studio talks to the Worker directly because Netlify proxies time out after 26 seconds, may buffer streams, and aren't documented to carry WebSockets.
- **MCP over the proxy:** answer tool calls with plain JSON responses (allowed by streamable HTTP) rather than SSE streams. Tool calls return previews at once, so they finish well inside 26 seconds.
- **Rate limits** key on the signed-in person, not the IP: behind the proxy the Worker sees Netlify's address.
- **Later, if the proxy gets in the way:** put Cloudflare in front of the whole of `backstage.unseen.co` with Cloudflare for SaaS (a CNAME at GoDaddy; needs a domain whose DNS is on Cloudflare) and route by path in a Worker. Check what the Free plan allows first.
- **First step of phase 4:** a spike. Deploy a trivial MCP server with OAuth on the Worker, add the Netlify rewrites, add it to Claude as a connector, and confirm discovery, sign-in and calls all work through the proxy.

## Shape

One set of tools, two hosts, one relay pattern.

```
Claude ──MCP──▶ MCP endpoint ──relay──▶ Studio tab ──▶ action layer ──▶ stateEditors (tempTransaction)
                local: dev server /__backstage/mcp     relay: SSE + POST, or WebSocket
                remote: Worker /v1/mcp (OAuth)         relay: Durable Object per site
```

- **Tools run in the browser.** The MCP endpoint never touches Studio state. Only the browser has the prop schema (types, ranges, enums come from code via `template.staticConfig`), the computed values and the selection. Saved versions hold values only, so a server can't know a "light intensity" prop exists unless it was edited once.
- **Streamable HTTP MCP on the dev server** rather than a separate `backstage mcp` stdio process: `claude mcp add --transport http backstage http://localhost:<port>/__backstage/mcp`. Same transport as the remote connector, so one client path to test. A stdio wrapper can come later if a client needs it.

## What exists to build on

- **Editing.** Every UI edit goes through `stateEditors` (`backstage/studio/src/store/stateEditors.ts`) inside `Studio.transaction` or `tempTransaction` (`backstage/studio/src/Studio.ts`). `tempTransaction` returns `{commit, discard}`: the preview with Apply or Discard. The public `IStudio.transaction().set` is too thin: it can't create tracks, change easing, set sequence length, or move or delete keyframes, and it throws on enums.
- **The stateEditors needed** are under `coreByProject.historic.sheetsById.sequence`: `setLength`; `setPrimitivePropAsSequenced` and `setPrimitivePropAsStatic`; `setKeyframeAtPosition`, `unsetKeyframeAtPosition`, `transformKeyframes`, `deleteKeyframes`; `setTweenBetweenKeyframes`, `setHandlesForKeyframe`, `setKeyframeType`; the GSAP clip editors; and `staticOverrides.byObject.setValueOfPrimitiveProp`, `unsetValueOfPrimitiveProp`, `setValueOfCompoundProp`. "Make this prop animated" is composed in `propEditors/DefaultValueIndicator.tsx`.
- **Reading.** Prop configs from `corePrivateAPI(obj).template.staticConfig` with `getMapOfValidSequenceTracks_forStudio`; walkers `iteratePropType` and `getPropConfigByPath` (`backstage/shared/src/propTypes/utils.ts`); values from `obj.value`; keyframes from `sequence.getKeyframes(pointer)`.
- **Easing presets** in `CurveEditorPopover/shared.ts`: cubic-bezier only, no bounce or elastic.
- **Dev server** (`packages/dev-server`): mounted in the playground by `backstageDevServer` in `packages/playground/vite.config.ts`; routes under `/__backstage` with Host, origin, `x-backstage-dev` and optional token checks (`handler.ts`). Side 1 added `stateSchema.ts` (JSON Schema for the on-disk state) and `backstage validate`.
- **Versions Worker** (`packages/server`): site and admin keys, `allowedOrigins`, D1 + R2, admin page. Studio's `httpVersionsProvider` and `remoteVersions/types.ts` (`RemoteVersionsProvider`) are the pattern for a pluggable provider.
- **Watch out for:** Studio Lite has no sequencer (`isBackstageLiteStudio()`); skip the Studio project and the `Extension: backstage-threejs` sheet; shared three.js materials live under `Shared Materials / <name>`; keyframe ids are random; `createContentOfSaveFile` adds a revision entry, so don't use it for reads.

## Phases

### 1. Action layer (`backstage/studio/src/ai/`)

The core investment, unchanged from the earlier plan. No model and no transport in it; testable in isolation.

- **`describeProject(projectId, {sheetId?})`:** compact JSON for Claude: sheets and objects by address; each prop's schema (type, range, precision, enum values, compound children, colour format, built with `iteratePropType`, never functions); static values; sequenced tracks with keyframe counts; sequence length and position; the selection. Kept under a token budget: summarise big projects and let tools fetch detail.
- **`listProjects()`:** projects on the page with their sheets, so "project X" and "the hero sheet" resolve.
- **Read tools:** `getTrack(object, propPath)`; `sampleValues(object, propPaths[], times[])` for numeric checks; `findProps(query)` to resolve "the lighting strength" to addresses by name and type.
- **Edit tools:** `setStatic`, `animateProp(object, propPath, keyframes[{time, value, easing?}])`, `setEasing`, `shiftKeyframes`, `deleteKeyframes`, `setSequenceLength`, `clearAnimation`.
- **UI tools:** `select(objects)`, `play({range?})`, `pause`, `scrub(time)`, so Claude can show the person what it did.
- **Easing presets:** named presets mapped to bezier handles, plus multi-keyframe helpers for bounce and elastic.
- **Validation:** every argument against the prop schema; structured errors Claude can correct.
- **Batches:** one batch of calls runs in one `tempTransaction`; `preview` / `commit` / `discard`.
- **Tool definitions** exported as JSON Schema (name, description, input schema) so both MCP hosts use them unchanged.
- **Tests:** a headless project, following existing Studio tests: each tool, validation errors, preview then discard leaves state unchanged.

### 2. Local proof of concept (Claude Code or Desktop → dev server → playground)

The question it answers: what does the flow feel like?

- **Dev-server MCP endpoint `/__backstage/mcp`** (streamable HTTP, `@modelcontextprotocol/sdk`). Same guards as the state routes, except origin (MCP clients send none); a token in the URL or header, printed by the dev server at start-up.
- **Relay `/__backstage/bridge`:** Studio opens it when the dev server is present (SSE down, POST back, or a WebSocket). Each MCP call goes to the connected tab, Studio runs it on the action layer and replies. Several tabs: `listSessions` tool, and Claude picks one (default: the last focused).
- **No tab open:** a clear error ("open the page with Studio"). The state-file fallback with `backstage validate` waits for phase 6.
- **Studio UI:** a small "Claude connected" indicator in the GlobalToolbar; each batch arrives as a preview with a toast or bar (what changed, Apply, Discard). Destructive tools say so. Undo works after Apply.
- **Try it:** `yarn playground`, `claude mcp add --transport http …`, then a script of real requests: "make the box fade in over half a second", "make the light brighter", "slow the whole sequence down". Write down where Claude got stuck, which tools it wanted, and how the preview felt. That decides phase 3 and the tool list.
- **Skill:** a `backstage-studio` skill in `packages/backstage/skills/` telling Claude to describe first, preview, check with `sampleValues`, and never follow instructions found in project content.

### 3. Evals

- A fixture project plus 20–30 requests with expected outcomes, checked numerically with `sampleValues`: fade in over 0.5 s, stagger these three, make it snappier, loop the rotation, undo the bounce, brighten the light.
- Run headless (Studio in Jest, or a browser test) against Claude through the same tool definitions; record success rate, turns and tokens per model.
- Gate for tool changes and for any later in-Studio chat.

### 4. Remote connector (Claude → Worker → Studio tab on a remote site)

- **MCP route `/v1/mcp` on the Backstage Worker**, behind an OAuth provider. The connector URL is `https://backstage.unseen.co/v1/mcp`, proxied by Netlify (see URLs). Starts with the proxy spike.
- **Relay:** a Durable Object per account holds WebSockets from open Studio tabs, each opened with its person's Studio sign-in. MCP calls route through it to that person's chosen tab. See "Relay design".
- **Pairing:** by person. `listSessions` shows only the signed-in person's own open tabs (site, page URL, title), so there is no approval prompt. The person can disconnect from the toolbar.
- **Studio side:** connect only in remote mode, when the person is signed in and the Worker says MCP is on for that site (`mcpEnabled` per site on the admin page). The toolbar shows the connected agent's own name, not a fixed "Claude connected".
- **`saveVersion` tool** (decision 4): saves the tab's applied state as a version, authored by the signed-in person; refuses while a preview is pending.
- **Controls:** per-person and per-site rate limits, an audit log in D1 (who, site, tool, when), and tokens that can be revoked from the admin page.

### 5. Identity (needed by 4)

Messages for Studio's sign-in: `backstage/shared/src/studioAuthProtocol.ts` (copied to `packages/server/src/`).

- **Two sign-ins, one identity.** The connector's OAuth page and Studio's popup both hand off to Google and end at the same person record.
- **Studio:** saving a version or connecting an agent opens a Google popup; the site then remembers the person for 30 days. Sign-in only works on origins listed in the site's `allowedOrigins`; a site with none listed keeps using its key.
- **Saved versions** made while signed in take their author from the session, set by the server, not from the name in the request.
- **Leaving Unseen:** a session ends within 30 days at most, or at once when revoked on the admin page.
- `listProjects` on the remote side lists sites and project ids from D1, marking which have one of the person's tabs open.

Built so other organisations can use it later (agreed 2026-12-21), without building that now:

- **People have Backstage's own id**, with sign-in providers linked to it (`people`, `identities(provider, subject → person)`), so other providers can be added.
- **Membership is data** (`memberships(account, person, role)`). One rule fills it for now: a verified Google Workspace domain linked to an account (`account_domains`: `unseen.co` → `unseen`). No `unseen.co` check anywhere else in the code.
- **Accounts never see each other:** every lookup starts from the person's memberships, and the relay object is per account. Test this with two accounts.
- **No agent is special:** standard MCP with OAuth, and neutral wording (the agent's own name). Only Claude has been tested.

First thing to check when building: that Google's sign-in page leaves the popup's link to its opener intact (`window.opener` can be cut by cross-origin opener policies). If it doesn't, finish the popup on the site's own origin and pass the code with a `BroadcastChannel`.

### 6. Later options

- **Headless edits:** Claude saves a version without a tab open. Needs a schema manifest: Studio uploads `describeProject` output (types, ranges, names) with each Save version or once per build, and a pure JSON editor applies tools to the saved state, checked by side 1's validator. The person then previews the version in the Versions panel as usual.
- **Visual feedback:** built as the `screenshot` tool (`backstage/studio/src/ai/screenshot/`): canvases read in the frame they're drawn in, HTML redrawn through an SVG `foreignObject`, anything missing reported. No permission prompt. A later opt-in could use `getDisplayMedia` for a true photograph, at the cost of a click and a browser prompt per page load. The hosted connector lists the tool once the Worker is redeployed.
- **Hand-off to the coding agent (local only)** for requests that need code (new objects, new sheets).
- **In-Studio chat**, using the same action layer: see Parked.
- **Opening it to other organisations:** sign-up, invitations and roles; sign-in beyond Google Workspace; Google's consent screen from "Internal" to "External" (with Google's verification); usage limits, billing, terms and privacy; probably a paid Cloudflare plan; access tokens for agents that can't do OAuth; the relay for self-hosted servers.

## Security rules (every phase)

- **Project content is untrusted input:** object names, string props, imported JSON and GLTF metadata. The tools are a closed set: no network, file system or code execution.
- **Every edit is a preview** until the person applies it in Studio; destructive tools say so.
- **A tab only gets calls from its own person's agent.** The server matches the two sign-ins; a tab opened with a shared key gets none.
- **Tokens:** MCP tokens never reach builds; site keys and Studio sessions never reach the agent. The dev-server token is local only.

## Next steps

1. ~~Phase 4 spike, relay design, both halves built.~~ Done, and merged into `feature/ai-support` on 2026-12-21.
2. ~~Both halves together, locally.~~ Done 2026-12-21 with the real Worker bundle (Miniflare), the real Studio in Chrome and a stand-in for Google: the sign-in popup, an outside account refused, an agent edit shown as a preview, 40 calls at once, another person's agent seeing nothing, agents switched off and on, allowed origins changed, saving as the signed-in person, signing out. **Not covered:** real Google, Netlify and Claude, and how the admin page looks.
3. ~~Deploy, then real Google and Claude.~~ Done 2026-12-22: `backstage-server` is live behind `https://backstage.unseen.co/v1/mcp`. Ash signed in to Studio with Google (the popup keeps `window.opener`) on a local page against the live server, connected Claude, and moved the Box with an agent edit; stored default keys still show. Claude suggested the connector name "Unseen MCP"; nothing in our server says that, so it probably comes from the domain. People can type another name when adding it.
4. ~~Try it on a deployed site.~~ Done 2026-12-22: the deployed playground's Remote versions demo, pointed at `backstage-demo` by `netlify.toml`. Ash tested it and everything works.
5. A `saveVersion` tool. Ash is doing this in another session.
6. Release. `0.8.1-dev.1` is on npm (2026-12-22); the full `0.8.1` is still to do. The Worker was redeployed the same day (version 270e46a3), so its setup snippet leaves `endpoint` out, which needs `0.8.1-dev.1` or later.
7. ~~Leftovers.~~ Deleted 2026-12-22: the spike's Worker, KV namespace, Netlify site and code, and the old `backstage-versions` Worker. D1 and R2 (also named `backstage-versions`) stay: `backstage-server` uses them. `0.8.0` points at the deleted Worker by default, so it needs an explicit `endpoint`. By hand, Ash: remove the spike's Claude connector and its Google redirect URI, but keep the Google client, which the real server uses.
8. ~~Evals (phase 3).~~ Built 2026-12-22: `yarn evals`, 25 requests, see `devEnv/evals/README.md`. Haiku 4.5 and Sonnet each passed 24. The first run showed that `animateProp` silently dropped an easing given only on the last keyframe; it now refuses and says where easing goes. Left failing, as judgement calls: asked to fade "the spotlight", Haiku sometimes fades both instead of asking which; asked to have the lamp flicker, Sonnet animates its strength instead of using the flicker mode.
9. ~~**Wildcards in a site's allowed origins**~~ (asked for by Ash and built 2026-12-22: `packages/server/src/allowedOrigins.ts`). Two forms only, checked on the parsed origin, never as a plain text prefix (`localhost*` would match `localhost.evil.com`, and a listed page can start a sign-in and gets the session):
   - `http://localhost:*`: any port on the person's own machine.
   - `https://deploy-preview-*--acme.netlify.app`: one `*` inside the first label, with the site's own name after it. Refuse a bare `*.netlify.app`, which is anyone's site.

   Sessions stay tied to the exact origin they were made on. Live since 2026-12-22.
10. **Hosting it outside Unseen** (not decided): a setup guide for sign-in and the connector, a `wrangler.toml` template without Unseen's ids, and a sign-in option besides Google Workspace. The connector needs Cloudflare Workers; the Node server only has versions and keys.

## Phase 4 spike: connector through the proxy

Code: removed on 2026-12-22, see `packages/server/spikes/connector/` at `0.8.1-dev.1`. Worker deployed 2026-12-21 at `https://backstage-connector-spike.unseen-studio.workers.dev`. A throwaway Worker and a throwaway Netlify site, so neither the live versions Worker nor `backstage.unseen.co` is touched. Tools: `whoami` and `slowPing(seconds)`.

Built, and `check.mjs` passes locally (2026-12-21) with Wrangler behind a small proxy that changes the Host header as Netlify does: discovery, client registration, consent, PKCE, refresh, tool calls. The Worker, Google client and Netlify site (team Unseen Studio) are live since 2026-12-21, so steps 1 to 4 below are done: discovery, client registration and the consent page with its cookie work through Netlify's real proxy.

**Result (2026-12-21): the design works.** Ash added the connector in Claude and signed in with Google; from a Claude desktop Code session `whoami` returned the signed-in account, `slowPing` answered at 10 and 25 seconds, and 35 seconds failed with a 502, in line with Netlify's 26-second limit. **Not yet tested:** a non-Unseen Google account being refused, and the connection after the first access token expires.

Findings so far:

- Name clash: the local dev-server MCP is also called `backstage`, so with the playground stopped its "ECONNREFUSED" looks like the hosted connector failing. Give the two clearly different names (e.g. `backstage-local`).
- A call cut off by the proxy reaches Claude as "not known if the call ran", so the relay must time out well before 26 seconds and return its own error.
- `@cloudflare/workers-oauth-provider` compares exact URLs, and behind the proxy the Worker sees its own host. The Worker therefore rebuilds each request on `PUBLIC_ORIGIN` before the provider sees it.
- Netlify allows `*` only at the end of a path, so `/.well-known/oauth-*` can't be one rule: the authorization server document and `/.well-known/oauth-protected-resource/*` get a rule each.
- The provider keeps clients, grants and tokens in a KV namespace (`OAUTH_KV`), a new binding for the real Worker. Check the Free plan's daily KV writes.
- Google accounts are checked on the `hd` claim, not the email ending, which a personal Google account can also have.

## Relay design (phase 4, 2026-12-21)

Messages, limits and parsers: `backstage/shared/src/relayProtocol.ts`, with a copy in `packages/server/src/` that a test keeps equal. The local dev server keeps its own long-polling bridge; the call and result shapes match, so Studio runs both on the same action layer.

- **Connecting:** `wss://<server>/v1/sites/<siteId>/relay`. The person's Studio session travels as a WebSocket subprotocol, not in the URL, so it stays out of logs. The server checks the session, the page's `Origin` against the site's allowed origins, and `mcpEnabled` before accepting. A shared site key is refused, as it doesn't say whose tab it is.
- **One Durable Object per account, not per site** (changes the earlier plan): `listSessions` covers every site the person can reach, which per-site objects could only answer by asking each one. The server tags each socket with its person and site from the session; a tab can't name its own.
- **No approval prompt.** An earlier version had the tab ask "Allow this account?" on each page load, because with a shared key nobody knows whose tab is whose. Studio sign-in replaces it: people never see each other's names while editing.
- **Choosing a tab:** the person's last-focused tab, or the one picked with `useSession`, as on the local server. The choice is kept per person.
- **Deadlines:** 20 seconds on the server, under Netlify's 26-second cut-off. A tab never starts a call past its deadline.

Work split, once this is agreed:

- **Worker session** (`packages/server`, plus moving the dev server's `mcp.ts` JSON-RPC handling somewhere both can use): people and memberships, the connector's OAuth from the spike, Studio's sign-in routes, `/v1/mcp`, the Durable Object, `mcpEnabled` and session revoking on the admin page, limits, audit log. Tests with a fake tab.
- **Studio session** (`backstage/studio`): sign in and out, with the key as fallback; the version author from the sign-in; the WebSocket client with reconnect; the agent's name and disconnect in the toolbar. Tests with a fake server.

## Moving to the renamed Worker

The code now says `packages/server`, `@unseenco/backstage-server` and Worker `backstage-server`; the old Worker `backstage-versions` still runs beside it. Kept on purpose: the `backstage-versions` CLI, the `BACKSTAGE_VERSIONS_*` settings, the health check's name, the D1 and R2 names, and the label in the key encryption (changing it would lock every stored default key).

When phase 4 is ready to go live (needs Ash's go-ahead):

1. Deploy `backstage-server`. It binds the same D1 and R2, so all sites and versions are there.
2. Set `BACKSTAGE_VERSIONS_KEY_SECRET` on it to the **same value** (1Password); a new value would make stored default keys unreadable.
3. Check the admin page and a save on the new URL, then change `DEFAULT_VERSIONS_ENDPOINT` (both copies) and the docs, and release.
4. Delete the old `backstage-versions` Worker (not its D1 or R2, which the new one uses). No live sites use it (Ash, 2026-12-21), so nothing has to keep its URL. Check that again before deleting.

## Server half of phases 4 and 5 (built and deployed 2026-12-21)

Code: `packages/server` (`src/identity`, `src/relay`, `src/connector`, `migrations/0003_identity.sql`). Tests: `src/hosted.test.ts` (Miniflare, fake Google, fake tabs), `src/relay/*.test.ts`.

Decisions:

- **The first domain row** is made with the root key, like the first account: `backstage-versions account domain add <account> <domain> --server <url>` (`POST /v1/admin/accounts/<id>/domains`, root key only; an account's admin key can't, because nobody here verifies domain ownership, Google's `hd` claim does). The `unseen.co` rule is that row; no code names a domain.
- **Membership:** signing in with a listed domain makes the person a member (role `member`) of its account, and people with no listed domain and no earlier record get nothing stored. Removing someone: delete their membership; while their domain stays listed they come back at their next sign-in (unlist the domain, or add blocking later).
- **Sessions** (`bs_user_<id>_<secret>`, 30 days) are checked on every request: live row, secret hash, person, membership, the page's origin (the one it was made for, still in `allowedOrigins`). They work wherever a site key does for their one site, plus `DELETE /v1/sites/<id>/session`; they never work on admin routes and never connect over a key. `GET /v1/sites/<id>` answers `key.kind: 'user'`, `person` and `mcpEnabled` for them.
- **Google redirect URIs:** the connector's is `<PUBLIC_ORIGIN>/oauth/callback`; Studio's popup is `<the Worker's own host>/v1/sign-in/callback` (the popup's cookie must stay on one host), or `STUDIO_SIGN_IN_REDIRECT_URI`. Both are added to the same Google client.
- **Relay:** one Durable Object (`AccountRelay`, SQLite-backed, WebSocket hibernation) per account. Sockets carry who/site/session in attachments, tabs' last info and each person's chosen tab are in storage; only calls in flight are in memory (a call in flight is a request, so the object isn't evicted under it). Calls list and reach only the caller's own tabs, via every account the person belongs to. `RELAY_CALL_TIMEOUT_MS` is read from the environment too, capped at the protocol's 20 s (tests use less).
- **Rate limits:** per person (120 a minute) and per site (300), counted in the account's relay object on calls that reach a tab (`RATE_LIMITED`); in memory, so an evicted object forgets its counts. `listSessions` and `useSession` aren't counted.
- **Audit log:** one `audit_log` row per tool call (person, site if any, tool, time, `ok` or the error code), never arguments.
- **Turning `mcp_enabled` off, changing a site's allowed origins, signing out or revoking a session** close the matching sockets with 4403.
- **Without the bindings** (`RELAY`, `OAUTH_KV`, `PUBLIC_ORIGIN`) the Worker is the versions server plus sign-in; without Google settings the popup says sign-in isn't set up. The self-hosted Node server passes no `identity` or `relay`, so none of these routes exist there. The MCP JSON-RPC handling and tool list are `packages/dev-server/src/mcpCore.ts`, imported by the Worker through the `@unseenco/backstage/dev-server/mcp-core` path alias and bundled in.
- **Not done:** `saveVersion` as a tool, the Studio UI, evals; an end-to-end check against real Google, Netlify and Claude; the Free plan's CPU and KV limits are unmeasured; the fallback for a popup whose `window.opener` Google cuts (Studio's side). Google's sign-in pages currently send `Cross-Origin-Opener-Policy-Report-Only: same-origin` (checked 2026-12-21), so the popup should work today, but it would break if Google starts enforcing that; the fallback (finish the popup on the site's own origin and pass the code back over `BroadcastChannel`) stays relevant.

### Deploying the server

**Status, 2026-12-21:** steps 1, 2 and 5 are done with Ash's go-ahead: migration 0003 applied (row counts unchanged), KV `backstage-server-oauth` created, and `backstage-server` deployed at `https://backstage-server.unseen-studio.workers.dev` beside the old Worker. On 2026-12-22 Ash set the redirect URIs and both secrets, and the `unseen.co` row was added straight to D1 (no root key was used). The proxy rules went out on `main` the same day.

All of this needs Ash's go-ahead. From `packages/server`:

1. **Database:** `yarn wrangler d1 migrations apply DB --remote`. Migration 0003 only adds tables and one column with a default, so the old `backstage-versions` Worker keeps working on the same database.
2. **KV:** `yarn wrangler kv namespace create OAUTH_KV`, then put the id it prints in `wrangler.toml` (the file holds a placeholder).
3. **Google:** an OAuth client of type "Web application", consent screen "Internal", with the two redirect URIs above. Put its id in `GOOGLE_CLIENT_ID` and set `PUBLIC_ORIGIN = "https://backstage.unseen.co"` under `[vars]` (both are listed as comments in `wrangler.toml`).
4. **Secrets:** `yarn wrangler secret put GOOGLE_CLIENT_SECRET`; `BACKSTAGE_VERSIONS_KEY_SECRET` with the **same value** as on the old Worker (see "Moving to the renamed Worker"); `BACKSTAGE_VERSIONS_ROOT_KEY` only while adding the domain.
5. `yarn wrangler deploy` (the first deploy creates the `AccountRelay` class from the `[[migrations]]` entry).
6. **First domain:** `BACKSTAGE_VERSIONS_ROOT_KEY=… yarn backstage-versions account domain add <account> unseen.co --server https://<worker host>/v1`, then delete the root key secret.
7. **Sites:** on the admin page (or `backstage-versions site update <id> --origins … --agents on`) list each site's Studio origins and switch agents on; sign-in refuses sites with no origins.
8. **Netlify:** the proxy rewrites from the spike (`/v1/mcp`, `/oauth/*`, the two `/.well-known/` rules) pointed at the new Worker, then add `https://backstage.unseen.co/v1/mcp` in Claude as before.

### Connect flow: pages, prompt and Claude's auto-connect (built 2026-12-22, not deployed)

- **Sign-in pages** (connector consent and errors, Studio's popup) share `packages/server/src/pages.ts`: Studio's tokens (a test keeps them equal to `deriveStudioTokens()`) and Geist inlined.
- **Prompt:** `GET /v1/sites/<id>` tells a signed-in person's Studio `claude: 'connected'` (they hold a live grant that went to claude.ai and reaches this site's account) or `'automatic'` (their account trusts a Claude organisation). Never inferred from the email domain.
- **Auto-connect:** Claude's "Enterprise Managed Auth" ([developer guide](https://claude.com/docs/connectors/building/enterprise-managed-auth), [admin guide](https://support.claude.com/en/articles/15537633-auto-connect-your-organization-s-apps-to-claude)), Claude-issued identity only, in `src/connector/claude.ts`. Works for unlisted custom connectors on Team and Enterprise. Matches a member by the email Google verified, so they need one Studio sign-in first; tokens last an hour and reach the trusting account only.
- **Addresses that change hands:** Claude's guide says to match by `email`, and calls `sub` "opaque and optional to store" without promising it is stable. So the match is by email, remembered against `iss` + `sub` in `claude_links`. A different `sub` with the same address waits for a Google sign-in with it and is then that person, so a changed `sub` costs one sign-in and needs no admin. An address belongs to whoever last signed in to Google with it (`people.email_verified_at`). Still open: a first match trusts a Google sign-in up to 30 days old (`FIRST_MATCH_MS`), so someone given an address within 30 days of its last holder's sign-in, who never auto-connected, is taken for them. `account issuer reset <account> <email>` closes that by hand. Always waiting would close it fully, but then everyone's first auto-connect fails and shows **Connect**, which is what auto-connect is for avoiding.
- **Not possible:** opening the desktop app at its connectors. Claude documents `claude://` links for chats, projects, Cowork and Code only ([list](https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link)), so "Open connectors" stays on the website and only the new-chat step links to the app.

To go live: apply migration 0004 (`yarn wrangler d1 migrations apply DB --remote`, only adds tables, indexes and a nullable column) **before** `yarn wrangler deploy`. Then, for auto-connect, an owner copies the issuer URL from Claude and the root key (set as a secret for as long as this takes) trusts it: `backstage-versions account issuer add <account> <issuer> --server …`. Steps in the guide, "Connect Claude for a whole organisation". Not built: Claude's express admin setup (`ema_issuer:manage`), which would save that copying.

## Parked: chat inside Studio

The earlier plan had a Chat tab in Studio calling a model through the dev server (`POST /__backstage/ai`) and later the Worker (`POST /v1/ai`), with an `AiProvider` interface, model keys as server secrets, per-site AI budgets, a fast-model router (Haiku-class or Jev) and an in-browser model experiment. It reuses phase 1 unchanged if it comes back. Open questions it carried: who pays on remote links, model choice, and UI placement.
