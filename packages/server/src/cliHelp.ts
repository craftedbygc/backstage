/** `backstage-versions --help`. `yarn docs:sync` copies it into the docs. */
export const HELP = `backstage-versions: the Backstage versions server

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
      removes nobody: pick one by person id from \`member list\`.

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
`
