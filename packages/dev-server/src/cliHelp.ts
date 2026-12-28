import {DEV_SERVER_DEFAULT_PORT} from './protocol'
import {DEFAULT_TOKEN_ENV_KEY, ENV_FILE} from './envFile'
import {DEFAULT_BACKUP_COUNT} from './backups'
import {DEFAULT_MCP_URL} from './claudeSetup'

/** `backstage --help`. `yarn docs:sync` copies it into the docs. */
export const HELP = `Usage: backstage <command> [options]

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
                    (default ${DEFAULT_MCP_URL})
  --config <file>   Config file (default: nearest backstage.config.json)

backstage dev options:
  --port <n>        Port to listen on (default ${DEV_SERVER_DEFAULT_PORT})
  --config <file>   Config file (default: nearest backstage.config.json)
  --origin <url>    Extra origin allowed to call the server (repeatable).
                    localhost, 127.0.0.1 and [::1] are always allowed.
  --token [value]   Require a token. Without a value, uses the one saved in
                    ${ENV_FILE} next to the config (creating it if needed),
                    for Studio to read. Or set BACKSTAGE_DEV_TOKEN.
  --env-key <name>  Key the token is saved under in ${ENV_FILE}
                    (default ${DEFAULT_TOKEN_ENV_KEY})
  --backups <n>     Earlier copies of each state file to keep in
                    .backstage/backups/ (default ${DEFAULT_BACKUP_COUNT}, 0 = off)
  --editor <cmd>    Editor for Studio's "Open in editor" (default: BACKSTAGE_EDITOR,
                    EDITOR, the editor running this terminal, or one on PATH)
  --mcp             Let Claude Code edit open Studio tabs over MCP. Offers to
                    add it to Claude Code if it isn't there; the token is kept
                    in .backstage/mcp-token next to the config
  -h, --help        Show this help
`
