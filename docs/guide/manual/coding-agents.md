# Coding agents

Backstage is a fork of Theatre.js, so coding agents such as Claude Code, Codex and Cursor tend to write Theatre.js code from memory: `@theatre/*` imports, old experimental names, studio in production. Backstage ships docs that match the installed version so agents can read the real API instead.

## Set up

Run this once from your project root, and again after upgrading:

```sh
npx backstage agents
```

It adds a marked block to `AGENTS.md` (creating the file if needed) that tells agents to read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` before writing Backstage code. If a `CLAUDE.md` exists, it also adds `@AGENTS.md` to it. It also installs the `backstage-studio` skill in `.claude/skills/backstage-studio/`, so Claude Code knows how to [edit Studio over MCP](./dev-server.md#connect-claude-code). Rerunning replaces only the block and the skill.

| Flag | Does |
| --- | --- |
| `--check` | exits non-zero if the block is missing or names another version (for CI) |
| `--print` | prints the block without writing anything |

Installing the package never writes these files. `backstage dev` prints a reminder while the block is missing or names an older version.

## Shipped docs

`node_modules/@unseenco/backstage/dist/docs/` holds:

- `AGENTS.md` — short rules (imports, Studio in development only, what not to hand-edit in state files) and a map of the files below.
- The guide as plain Markdown, the same pages as this site.
- The API reference as Markdown, one file per entry point.

Everything there matches the version in `node_modules`, so it stays right after an upgrade, unlike what an agent remembers or finds on the web.

## Skills

Four skills ship in `node_modules/@unseenco/backstage/skills/`. Each walks an agent through one task and links to the docs above:

| Skill | For |
| --- | --- |
| `backstage-setup` | adding Backstage to a project: install, Studio in development only, the [dev server](./dev-server.md), a first object and sequence, the agent docs pointer |
| `backstage-threejs` | driving a Three.js scene: `autoAddObject`, `autoAddMaterial`, `autoAddUniforms`, `autoAddCamera`, the Studio extension, teardown |
| `backstage-extension` | writing a [Studio extension](./authoring-extensions.md): toolbar controls, panes, selection |
| `backstage-studio` | editing Studio over MCP: finding props, animating them, checking the preview (`npx backstage agents` installs this one for Claude Code) |

The `AGENTS.md` block already points agents at them. To add all of them to an agent's skill list:

```sh
npx skills add ./node_modules/@unseenco/backstage/skills
# or
npx @tanstack/intent@latest install
```

## llms.txt

For agents that browse instead of reading `node_modules`:

- [`/llms.txt`](https://backstage.unseen.co/llms.txt) — the agent index with absolute links ([llmstxt.org](https://llmstxt.org) format).
- [`/docs/llms-full.txt`](https://backstage.unseen.co/docs/llms-full.txt) — every guide and API page in one file.
- [Context7](https://context7.com) indexes `docs/guide` from the repository, with the same rules as `AGENTS.md`.

These follow the latest release. The copy in `node_modules` follows your installed version, so prefer it.

## Let agents check their edits

Agents sometimes edit state JSON by hand. Static values under `staticOverrides` are safe to change; sequences, keyframes and `revisionHistory` are not. Have them run:

```sh
npx backstage validate
```

It checks every state file in `backstage.config.json` against the state JSON Schema and exits non-zero on errors ([Validate state files](./dev-server.md#validate-state-files)).
