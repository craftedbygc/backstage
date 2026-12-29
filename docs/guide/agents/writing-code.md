---
title: Writing Backstage code
order: 2
---

# Writing Backstage code

Coding agents such as Claude Code, Codex and Cursor tend to write Theatre.js
code from memory: `@theatre/*` imports, old experimental names, Studio in
production. Backstage ships docs that match the installed version, so your agent
can read the real API instead. To have an agent change the animation itself, see
[Editing Studio on your machine](./edit-on-your-machine.md).

## Set up

Run this once from your project root, and again after upgrading:

```sh
npx backstage agents
```

It does three things:

- Adds a marked block to `AGENTS.md` (creating the file if needed) that tells
  agents to read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` before
  writing Backstage code.
- If you have a `CLAUDE.md`, adds `@AGENTS.md` to it. Claude Code reads
  `CLAUDE.md`, so without one, create it and run the command again.
- Installs the `backstage-studio` skill in `.claude/skills/backstage-studio/`.

Running it again replaces only the block and the skill.

| Flag      | Does                                                                     |
| --------- | ------------------------------------------------------------------------ |
| `--check` | exits non-zero if the block is missing or names another version (for CI) |
| `--print` | prints the block without writing anything                                |

Installing the package never writes these files. `backstage dev` prints a
reminder while the block is missing or names another version.

## Shipped docs

`node_modules/@unseenco/backstage/dist/docs/` holds:

- `AGENTS.md`: short rules (imports, Studio in development only, what not to
  hand-edit in state files) and a map of the files below.
- The guide as plain Markdown, the same pages as this site.
- The API reference as Markdown, one file per entry point.

It matches the version in `node_modules`, so it stays right after an upgrade,
unlike what an agent remembers or finds on the web.

## Skills

Five skills ship in `node_modules/@unseenco/backstage/skills/`. Each walks an
agent through one task and links to the docs above:

| Skill                 | For                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `backstage-setup`     | adding Backstage to a project: install, Studio in development only, the [dev server](../ship/dev-server.md), a first object |
| `backstage-threejs`   | driving a [Three.js](../integrations/three-js.md) scene: the `autoAdd*` helpers, the Studio extension, teardown             |
| `backstage-extension` | panels and [Studio extensions](../extend/panes.md), [controls for props](../extend/custom-props.md), panels for visitors    |
| `backstage-theme`     | giving Studio a brand's colours, corners and fonts with a [theme](../extend/themes.md)                                      |
| `backstage-studio`    | editing Studio over MCP: finding props, animating them, checking the preview                                                |

The `AGENTS.md` block already points agents at them. To add all of them to an
agent's skill list:

```sh
npx skills add ./node_modules/@unseenco/backstage/skills
# or
npx @tanstack/intent@latest install
```

## llms.txt

For agents that browse instead of reading `node_modules`:

- [`/llms.txt`](https://backstage.unseen.co/llms.txt): the agent index, with
  absolute links ([llmstxt.org](https://llmstxt.org) format).
- [`/docs/llms-full.txt`](https://backstage.unseen.co/docs/llms-full.txt): every
  guide and API page in one file.

These follow the latest release. The copy in `node_modules` follows your
installed version, so prefer it.

## Let agents check their edits

Agents sometimes edit state JSON by hand. Static values under `staticOverrides`
are safe to change; sequences, keyframes and `revisionHistory` are not. Have
them run:

```sh
npx backstage validate
```

It checks every state file listed in `backstage.config.json` against the state
JSON Schema and exits non-zero on errors
([Validate state files](../reference/cli.md#validate-state-files)).
