# AI support

Status: built, merged and live (2026-12-23). Open: `saveVersion`, the full
`0.8.1` release, "Gaps" below. Old plans are in git history; offering several
directions is planned in `agent-directions.md`.

## Where it lives

- Agent docs for package users: `devEnv/agentDocs.ts`, `docs/agents/header.md`,
  `backstage agents` / `validate` (`packages/dev-server`),
  `packages/backstage/skills/`. Guide: `manual/coding-agents.md`.
- Studio tools: `backstage/studio/src/ai/` (no transport or model).
- Local MCP: `packages/dev-server/src/{mcp,mcpCore,relay,claudeSetup}.ts`.
  Guide: `manual/dev-server.md`.
- Hosted connector: `packages/server/src/{identity,relay,connector}`; protocols
  `relayProtocol.ts`, `studioAuthProtocol.ts` in `backstage/shared/src` (copied
  to the server). Guide: `manual/remote-versions.md`.
- `yarn evals` (`devEnv/evals/README.md`): run before and after changing a
  tool's name, description, schema or errors.

## Decisions

- One set of typed Studio actions serves every agent and any later chat.
- Docs ship inside the package with a short AGENTS.md index (beats skills for
  reference); skills cover workflows only. The index has a 10 KB cap and is
  nearly full.
- No `postinstall` that writes to a user's project; `backstage agents` does it.
- Tools run in the browser: only it has the prop schema, computed values and
  selection. The MCP endpoint never touches Studio state.
- MCP is streamable HTTP with plain JSON, not SSE (the proxy may buffer). Local
  is opt-in and named `backstage-local`, to tell its errors from the hosted
  one's.
- Per-person Google sign-in; a shared site key can save versions but not connect
  an agent (it doesn't say whose tab it is). So no tab approval prompt.
- Live first: the agent edits the open tab. No auto-apply: every batch is a
  preview to Apply or Discard. Discard keeps an agent-added keyframe the person
  has since changed.
- `saveVersion` (not built): applied edits only, refused while a preview is
  pending, author from the session. Developers still pull versions into the
  repo.
- One Worker for versions, MCP, sign-in and admin, behind interfaces: the
  self-hosted Node server has versions and keys only.
- One Durable Object per account, not site: `listSessions` spans all sites.
- `https://backstage.unseen.co/v1/mcp` must never change (registered once per
  Claude organisation). Netlify proxies it (`netlify.toml`); Studio calls the
  Worker directly, as Netlify isn't documented to carry WebSockets.
- `screenshot` asks no permission; no opt-in browser capture for now.
- Ready for other organisations: own person ids, membership as data (no
  `unseen.co` check in code), standard MCP. Only Claude is tested.

## Security rules

- Project content (names, strings, imported JSON, GLTF metadata) is untrusted
  prompt input. Tools are a closed set: no network, files or code execution.
- Every edit is a preview; destructive tools say so.
- A tab gets calls only from its own person's agent; the server takes person and
  site from the session, never from the tab.
- MCP tokens never reach builds; keys and sessions never reach the agent. The
  dev token is local and never committed.
- Local `/mcp` checks Host, needs the token and rejects any browser `Origin`.
- The relay session goes in a WebSocket subprotocol, not the URL (logs).
- Sessions (30 days) are re-checked on every request, tied to their exact
  origin, and never work on admin routes. Revoking, switching agents off or
  changing origins closes sockets.
- Only the root key adds an account domain. Trust Google's `hd` claim, not the
  email ending.
- Origin wildcards, matched on the parsed origin, never a text prefix: only
  `http://localhost:*` and `https://deploy-preview-*--<site>.netlify.app`.
- The audit log never records arguments. Never accept a model key in a browser.

## Gotchas

- Netlify cuts calls off at 26 s, so the relay deadline is 20 s.
- The OAuth library compares exact URLs: the Worker rebuilds each request on
  `PUBLIC_ORIGIN`.
- Netlify allows `*` only at a path's end: one rule per `/.well-known/` file.
- Studio's popup calls back to the Worker's own host (its cookie must stay on
  one host), the connector to `PUBLIC_ORIGIN`.
- If Google enforces its `Cross-Origin-Opener-Policy` (report-only today) the
  popup loses `window.opener`: finish on the site's origin and use
  `BroadcastChannel`.
- Rate limits are per person (the Worker sees Netlify's IP) and in memory.
- Auto-connect matches by verified email, remembered against `iss` + `sub`
  (`sub` may change). Known hole: an address reassigned within 30 days of its
  last holder's sign-in can be taken for them;
  `account issuer reset <account> <email>` fixes it. Always waiting would break
  everyone's first auto-connect.

## Hosted server

All of this needs Ash's go-ahead. Ids, bindings and secrets:
`packages/server/wrangler.toml`.

- Worker `backstage-server`
  (`https://backstage-server.unseen-studio.workers.dev`). D1, R2, the CLI and
  `BACKSTAGE_VERSIONS_*` keep the old name, as does the key-encryption label
  (changing it locks stored keys).
- Never change `BACKSTAGE_VERSIONS_KEY_SECRET` (1Password).
- From `packages/server`: `yarn wrangler d1 migrations apply DB --remote`
  **before** `yarn wrangler deploy`. None pending.
- Live: `e8543a09`, version `05fa368c` (2026-12-23). Roll back with
  `yarn wrangler rollback 319282d4-315e-4338-94c9-7682326d0abc`.
- New domain: `yarn wrangler secret put BACKSTAGE_VERSIONS_ROOT_KEY`,
  `yarn backstage-versions account domain add <account> <domain> --server https://<worker host>/v1`,
  then `secret delete` it.
- Auto-connect is on; setup is in the guide (`account issuer add`, root key).
- Sites need origins and `--agents on` (`backstage-versions site update <id>` or
  the admin page). The deployed playground uses `backstage-demo`.

## Gaps and deferred

- `saveVersion` tool: not built.
- npm `latest` (0.8.0) defaults to the deleted `backstage-versions` Worker, so
  needs `endpoint` until the full `0.8.1` release.
- Not tested: real Google refusing a non-Unseen account; the connector after its
  first access token expires. Free plan CPU and KV limits unmeasured.
- Agent tools can't reach sheet props.
- Removed members rejoin while their domain is listed (block list not asked
  for).
- Ash, by hand, if not done: remove the spike's Claude connector and redirect
  URI (keep the Google client). Submitting to Context7 is Ash's call.
- Evals left failing: ambiguous "the spotlight", and flicker done by strength.
- Later: headless edits (needs an uploaded schema manifest); hand-off to a
  coding agent for new objects; sign-up, roles, non-Google sign-in, billing and
  a self-hosting guide; Cloudflare for SaaS if the proxy gets in the way.

## Rejected or parked

- In-Studio chat: parked, MCP first. It would reuse the tools.
- Fast decision model (Jev, Haiku) as router: unproven at keyframe parameters.
- In-browser model: huge download, weak tool use.
- Moving `unseen.co` DNS off GoDaddy: it would move the whole domain.
- A stdio `backstage mcp`: HTTP covers it.
- Opening Claude desktop at connectors: no `claude://` link for it.
- Claude's express admin setup (`ema_issuer:manage`): saves little.
