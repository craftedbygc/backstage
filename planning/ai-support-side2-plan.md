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

1. **Identity: per-person sign-in.** The connector's OAuth sign-in is Google, limited to `unseen.co` accounts. Every signed-in Unseen person reaches every site in account `unseen` (the same reach as today's "Everyone" keys); per-site grants come later. This changes the remote versions rule "no per-user auth" for the MCP connector only; Studio's site keys stay as they are.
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
- **Relay:** a Durable Object per account holds WebSockets from open Studio tabs (Studio authenticates with the site key it already has). MCP calls route through it to the chosen tab. See "Relay design". Check Durable Objects and WebSocket limits on the Workers Free plan.
- **Pairing and consent:** Claude's `listSessions` shows open tabs on sites the person can reach (site, page URL, who opened it). The first call into a tab shows "Claude (Ash) wants to edit this page: Allow?" in Studio; nothing runs until it's allowed. The person can disconnect from the toolbar.
- **Studio side:** connect only in remote mode when a site key is present and the Worker says MCP is on for that site (`mcpEnabled` per site on the admin page).
- **`saveVersion` tool** (decision 4): saves the tab's applied state as a version, authored by the signed-in person; refuses while a preview is pending.
- **Controls:** per-person and per-site rate limits, an audit log in D1 (who, site, tool, when), and tokens that can be revoked from the admin page.

### 5. Identity (needed by 4)

Follows decision 1:

- The OAuth provider's sign-in page hands off to Google, limited to `unseen.co`. Tokens carry the email.
- Access: every signed-in Unseen account reaches every site in account `unseen`; a per-site list of people comes later if clients get their own access.
- `listProjects` on the remote side then lists sites and project ids from D1, marking which have an open tab.
- Saved versions get a real author (the signed-in email), not a self-declared name, when saved through Claude.

### 6. Later options

- **Headless edits:** Claude saves a version without a tab open. Needs a schema manifest: Studio uploads `describeProject` output (types, ranges, names) with each Save version or once per build, and a pure JSON editor applies tools to the saved state, checked by side 1's validator. The person then previews the version in the Versions panel as usual.
- **Visual feedback:** a screenshot of the page or the three.js canvas returned as an image result, so Claude can see what it changed.
- **Hand-off to the coding agent (local only)** for requests that need code (new objects, new sheets).
- **In-Studio chat**, using the same action layer: see Parked.

## Security rules (every phase)

- **Project content is untrusted input:** object names, string props, imported JSON and GLTF metadata. The tools are a closed set: no network, file system or code execution.
- **Every edit is a preview** until the person applies it in Studio; destructive tools say so.
- **A tab only runs calls after its person allows the connection**, and only for the site it's on.
- **Tokens:** MCP tokens never reach builds; site keys never reach Claude. The dev-server token is local only.

## Next steps

1. ~~Phases 1 and 2~~ built on `feature/ai-support` (`planning/ai-support-side2-poc-plan.md`). Ash tried them locally: everything worked (reported 2026-12-21, no detailed findings kept).
2. **Phase 4 and 5 (chosen 2026-12-21, before evals).** Order: the proxy spike below; ~~rename the Worker in code and fix the relay message format~~ (done, see "Relay design"); then the Worker side (sign-in, MCP route, relay, limits, audit log, admin) and the Studio side (relay connection, consent prompt, disconnect) in parallel; then `saveVersion` and an end-to-end check on a staging site.
3. Evals (phase 3) after that.

## Phase 4 spike: connector through the proxy

Code: `packages/server/spikes/connector/`. Worker deployed 2026-12-21 at `https://backstage-connector-spike.unseen-studio.workers.dev`. A throwaway Worker and a throwaway Netlify site, so neither the live versions Worker nor `backstage.unseen.co` is touched. Tools: `whoami` and `slowPing(seconds)`.

Built, and `check.mjs` passes locally (2026-12-21) with Wrangler behind a small proxy that changes the Host header as Netlify does: discovery, client registration, consent, PKCE, refresh, tool calls. The Worker, Google client and Netlify site (team Unseen Studio) are live since 2026-12-21, so steps 1 to 4 below are done: discovery, client registration and the consent page with its cookie work through Netlify's real proxy.

**Result (2026-12-21): the design works.** Ash added the connector in Claude and signed in with Google; from a Claude desktop Code session `whoami` returned the signed-in account, `slowPing` answered at 10 and 25 seconds, and 35 seconds failed with a 502, in line with Netlify's 26-second limit. **Not yet tested:** a non-Unseen Google account being refused, and the connection after the first access token expires.

Findings so far:

- Name clash: the local dev-server MCP is also called `backstage`, so with the playground stopped its "ECONNREFUSED" looks like the hosted connector failing. Give the two clearly different names (e.g. `backstage-local`).
- A call cut off by the proxy reaches Claude as "not known if the call ran", so the relay must time out well before 26 seconds and return its own error.
- `@cloudflare/workers-oauth-provider` compares exact URLs, and behind the proxy the Worker sees its own host. The Worker therefore rebuilds each request on `PUBLIC_ORIGIN` before the provider sees it.
- Netlify allows `*` only at the end of a path, so `/.well-known/oauth-*` can't be one rule: the authorization server document and `/.well-known/oauth-protected-resource/*` get a rule each.
- The provider keeps clients, grants and tokens in a KV namespace (`OAUTH_KV`), a new binding for the real Worker. Check the Free plan's daily KV writes.
- Google accounts are checked on the `hd` claim, not the email ending, which a personal Google account can also have.

To finish it (from `packages/server`):

1. Google Cloud console: an OAuth client of type "Web application", consent screen "Internal", redirect URI `https://backstage-connector-spike.netlify.app/oauth/callback`. Put the client id in `GOOGLE_CLIENT_ID` in the spike's `wrangler.toml`.
2. `yarn wrangler deploy -c spikes/connector/wrangler.toml`, then `yarn wrangler secret put GOOGLE_CLIENT_SECRET -c spikes/connector/wrangler.toml`.
3. Create the Netlify site `backstage-connector-spike` and deploy `spikes/connector/netlify` to it. If the name is taken, change `PUBLIC_ORIGIN` and the redirect URI to match.
4. `node spikes/connector/check.mjs https://backstage-connector-spike.netlify.app --discovery-only`.
5. Add `https://backstage-connector-spike.netlify.app/v1/mcp` to Claude as a custom connector, sign in, ask it to call `whoami`, then `slowPing` with 10, 25 and 35 seconds. Also try a non-Unseen Google account: it must be refused.
6. Record the results here, then delete the Worker, its KV namespace, the Netlify site and the redirect URI.

## Relay design (phase 4, 2026-12-21)

Messages, limits and parsers: `backstage/shared/src/relayProtocol.ts`, with a copy in `packages/server/src/` that a test keeps equal. The local dev server keeps its own long-polling bridge; the call and result shapes match, so Studio runs both on the same action layer.

- **Connecting:** `wss://<server>/v1/sites/<siteId>/relay`. The site key travels as a WebSocket subprotocol, not in the URL, so it stays out of logs. The server checks the key, the page's `Origin` against the site's allowed origins, and `mcpEnabled` before accepting.
- **One Durable Object per account, not per site** (changes the earlier plan): `listSessions` covers every site the person can reach, which per-site objects could only answer by asking each one. The server tags each socket with its site after checking the key; a tab can't name its own.
- **Consent lives in the tab.** Each call names the signed-in person; the tab runs nothing until its person allows that account, for that page load. While they decide it may hold the call, then answers `CONSENT_PENDING` and Claude tries again. No consent state on the server.
- **Choosing a tab:** with one open tab, calls go there; with several, `CHOOSE_SESSION` until Claude calls `useSession`. Unlike the local server it never guesses the last-focused tab, which could be someone else's. The choice is kept per signed-in person.
- **Deadlines:** 20 seconds on the server, and the tab answers 2 seconds before that, so Netlify's 26-second cut-off is never reached. A tab never starts a call past its deadline.

Work split, once this is agreed:

- **Worker session** (`packages/server`, plus moving the dev server's `mcp.ts` JSON-RPC handling somewhere both can use): Google sign-in from the spike, `/v1/mcp`, the Durable Object, `mcpEnabled` on the admin page, limits, audit log. Tests with a fake tab.
- **Studio session** (`backstage/studio`): the WebSocket client with reconnect, the consent prompt, disconnect in the toolbar. Tests with a fake server.

## Moving to the renamed Worker

The code now says `packages/server`, `@unseenco/backstage-server` and Worker `backstage-server`; the live Worker is still `backstage-versions` and hasn't been touched. Kept on purpose: the `backstage-versions` CLI, the `BACKSTAGE_VERSIONS_*` settings, the health check's name, the D1 and R2 names, and the label in the key encryption (changing it would lock every stored default key).

When phase 4 is ready to go live (needs Ash's go-ahead):

1. Deploy `backstage-server`. It binds the same D1 and R2, so all sites and versions are there.
2. Set `BACKSTAGE_VERSIONS_KEY_SECRET` on it to the **same value** (1Password); a new value would make stored default keys unreadable.
3. Check the admin page and a save on the new URL, then change `DEFAULT_VERSIONS_ENDPOINT` (both copies) and the docs, and release.
4. Delete the old `backstage-versions` Worker (not its D1 or R2, which the new one uses). No live sites use it (Ash, 2026-12-21), so nothing has to keep its URL. Check that again before deleting.

## Parked: chat inside Studio

The earlier plan had a Chat tab in Studio calling a model through the dev server (`POST /__backstage/ai`) and later the Worker (`POST /v1/ai`), with an `AiProvider` interface, model keys as server secrets, per-site AI budgets, a fast-model router (Haiku-class or Jev) and an in-browser model experiment. It reuses phase 1 unchanged if it comes back. Open questions it carried: who pays on remote links, model choice, and UI placement.
