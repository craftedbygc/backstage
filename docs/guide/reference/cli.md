---
title: Command line
order: 1
---

# Command line

The package installs a `backstage` command: run it with
`npx backstage <command>`, from your app's folder. Every flag is listed
[below](#backstage-help).

## `backstage dev`

Runs the [dev server](../ship/dev-server.md), so Studio can write state files.

```sh
npx backstage dev
npx backstage dev --port 4800 --config apps/site/backstage.config.json
npx backstage dev --origin http://myapp.local:3000
npx backstage dev --token      # pages must send a secret
npx backstage dev --mcp        # let an agent edit open Studio tabs
```

It reads [`backstage.config.json`](./config-file.md) and prints the address and
the projects it knows. Stop it with Ctrl+C. Details:
[Require a token](../ship/dev-server.md#require-a-token) and
[Edit on your machine](../agents/edit-on-your-machine.md).

## `backstage agents`

Points coding agents at the docs shipped with the installed version. It adds a
marked block to `AGENTS.md`, imports that from `CLAUDE.md` if you have one, and
installs the `backstage-studio` skill in `.claude/skills/`. Run it again after
upgrading. See [Writing Backstage code](../agents/writing-code.md).

```sh
npx backstage agents
npx backstage agents --check   # in CI: fails if the block is missing or out of date
npx backstage agents --print   # show the block, write nothing
```

## Validate state files

`backstage validate` checks state files, which people and coding agents
sometimes edit by hand:

```sh
npx backstage validate                 # every project in backstage.config.json
npx backstage validate --config apps/site/backstage.config.json
npx backstage validate src/backstage/homepage.json
```

Errors name the JSON pointer of the bad value, for example
`/sheetsById/Main/sequencesById/default/length: must be ≥ 0`, and the command
exits non-zero, so it works in CI. Unknown properties are warnings. A project
whose file doesn't exist yet is skipped. The dev server runs the same check on
every save and rejects invalid state with the same messages.

The JSON Schema ships with the package as
`@unseenco/backstage/schema/project-state.json`. For completion and checks in VS
Code, map your state files to it in `.vscode/settings.json` (Studio rewrites the
file on save, so a `$schema` key inside it would not last):

```json
{
  "json.schemas": [
    {
      "fileMatch": ["src/backstage/*.json"],
      "url": "./node_modules/@unseenco/backstage/dist/schema/project-state.schema.json"
    }
  ]
}
```

From code, `validateProjectState(state)` from `@unseenco/backstage/dev-server`
returns `{ ok, errors, warnings }`.

## `backstage resolve`

After a git merge, fixes the conflict git reports in a state file's
`revisionHistory`. With no files it checks every project, like `validate`.

```sh
npx backstage resolve
npx backstage resolve src/backstage/homepage.json
git add src/backstage/homepage.json
```

It changes nothing if the animation data conflicts too. See
[Merge branches](../ship/saving.md#merge-branches).

## `backstage mcp add`

Adds the dev server's MCP endpoint to Claude Code, as `backstage-local`, or
updates its address and token. Start the dev server with MCP on first
(`backstage dev --mcp`, or `mcp: true` in the Vite plugin): that creates the
token it needs.

```sh
npx backstage mcp add
npx backstage mcp add --url http://localhost:5173/__backstage/mcp   # the Vite plugin
npx backstage mcp add --config apps/site/backstage.config.json
```

Use the address the dev server prints. Start a new Claude Code session
afterwards. See [Edit on your machine](../agents/edit-on-your-machine.md).

## `backstage --help`

<!-- sync:cli-backstage -->

```text
Usage: backstage <command> [options]

Commands:
  backstage dev     Run the dev server, so Studio can save project state files
  backstage agents  Point coding agents at the docs for the installed version:
                    adds a marked block to AGENTS.md (and @AGENTS.md to CLAUDE.md)
                    and installs the backstage-studio skill in .claude/skills/
  backstage validate [file...]
                    Check project state files against the state schema. With no
                    files, checks the projects in backstage.config.json
  backstage resolve [file...]
                    After a git merge: resolve the conflict in a state file's
                    revisionHistory. Changes nothing if animation data
                    conflicts too. With no files, as for validate
  backstage mcp add
                    Add the dev server's MCP endpoint to Claude Code (runs
                    claude mcp add), or update its address and token there

backstage agents options:
  --check           Exit non-zero if the block is missing or names another version
  --print           Print the block instead of writing files

backstage validate and resolve options:
  --config <file>   Config file (default: nearest backstage.config.json)

backstage mcp add options:
  --url <url>       The endpoint, as the dev server prints it
                    (default http://127.0.0.1:4718/__backstage/mcp)
  --config <file>   Config file (default: nearest backstage.config.json)

backstage dev options:
  --port <n>        Port to listen on (default 4718)
  --config <file>   Config file (default: nearest backstage.config.json)
  --origin <url>    Extra origin allowed to call the server (repeatable).
                    localhost, 127.0.0.1 and [::1] are always allowed.
  --token [value]   Require a token. Without a value, uses the one saved in
                    .env.local next to the config (creating it if needed),
                    for Studio to read. Or set BACKSTAGE_DEV_TOKEN.
  --env-key <name>  Key the token is saved under in .env.local
                    (default VITE_BACKSTAGE_DEV_TOKEN)
  --backups <n>     Earlier copies of each state file to keep in
                    .backstage/backups/ (default 10, 0 = off)
  --editor <cmd>    Editor for Studio's "Open in editor" (default: BACKSTAGE_EDITOR,
                    EDITOR, the editor running this terminal, or one on PATH)
  --mcp             Let Claude Code edit open Studio tabs over MCP. Offers to
                    add it to Claude Code if it isn't there; the token is kept
                    in .backstage/mcp-token next to the config
  -h, --help        Show this help
```

<!-- /sync -->
