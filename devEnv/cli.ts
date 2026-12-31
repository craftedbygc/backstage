import sade from 'sade'
import {$, fs, path} from '@cspotcode/zx'

if (process.platform === 'win32') {
  $.shell = 'cmd.exe'
  $.prefix = ''
}

const prog = sade('cli').describe('CLI for Backstage.js development')

// better quote function from https://github.com/google/zx/pull/167
$.quote = function quote(arg) {
  if (/^[a-z0-9@/_.-]+$/i.test(arg)) {
    return arg
  }
  return (
    `$'` +
    arg
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\f/g, '\\f')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t')
      .replace(/\v/g, '\\v')
      .replace(/\0/g, '\\0') +
    `'`
  )
}

const packagesToPublish = ['@unseenco/backstage']

const packageDirByName: Record<string, string> = {
  '@unseenco/backstage': 'packages/backstage',
}

/**
 * Publishes a workspace package to npm.
 *
 * Uses `yarn pack` so workspace:* deps are rewritten to real versions in the
 * tarball, then `npm publish` so credentials from `npm login` (or NODE_AUTH_TOKEN
 * in CI) are used. Plain `yarn npm publish` requires separate Yarn auth config.
 */
async function publishPackageToNpm(packageName: string, npmTag: string) {
  const repoRoot = path.join(__dirname, '..')
  const packageDir = path.join(repoRoot, packageDirByName[packageName])
  const tarballName = '.publish-tarball.tgz'
  const tarballPath = path.join(packageDir, tarballName)

  const prevCwd = process.cwd()

  try {
    await $`yarn workspace ${packageName} pack --out ${tarballName}`
    // Use a relative tarball path from the package dir so zx doesn't bash-quote
    // Windows absolute paths when running under cmd.exe.
    process.chdir(packageDir)
    await $`npm publish ${tarballName} --access public --tag ${npmTag}`
  } finally {
    process.chdir(prevCwd)
    await fs.remove(tarballPath)
  }
}

/** Workspaces a release builds before `@unseenco/backstage` assembles them. */
const releaseWorkspaces = [
  'backstage',
  '@unseenco/backstage-dataverse',
  '@unseenco/backstage-react',
  '@unseenco/backstage-browser-bundles',
  '@unseenco/backstage-threejs',
  '@unseenco/backstage-gsap',
  '@unseenco/backstage-animejs',
  '@unseenco/backstage-dev-server',
]

/**
 * The TypeScript solution build. Await it before building workspaces, so that
 * their own `tsc --build` has nothing left to write. In parallel, several of
 * them write the same declaration files, and one can read a file that another
 * has just emptied.
 */
async function buildDeclarations() {
  await $`yarn run build:ts`
}

/** Builds everything the published package ships, then assembles it. */
async function buildReleasePackages(skipTypescriptEmit: boolean) {
  if (!skipTypescriptEmit) await buildDeclarations()
  await Promise.all(
    releaseWorkspaces.map((workspace) =>
      skipTypescriptEmit
        ? $`yarn workspace ${workspace} run build:js`
        : $`yarn workspace ${workspace} run build`,
    ),
  )
  await $`yarn workspace @unseenco/backstage run build`
}

/**
 * The npm dist-tag for a version: `latest` for x.y.z, else its prerelease id
 * (`dev`, `rc` or `beta`). Undefined for any other shape.
 */
function npmTagForVersion(version: string): string | undefined {
  if (/^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(version)) return 'latest'
  const matches = version.match(
    /^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\-(dev|rc|beta)\.[0-9]{1,3}$/,
  )
  return matches?.[1]
}

function publishedPackageVersion(): string {
  return require('../packages/backstage/package.json').version
}

prog
  .command(
    'build clean',
    'Cleans the build artifacts and output directories of all the main packages',
  )
  .action(async () => {
    const packages = [
      'backstage',
      '@unseenco/backstage-dataverse',
      '@unseenco/backstage-react',
      '@unseenco/backstage-browser-bundles',
      '@unseenco/backstage-threejs',
      '@unseenco/backstage-gsap',
      '@unseenco/backstage-animejs',
      '@unseenco/backstage-dev-server',
      '@unseenco/backstage-server',
      '@unseenco/backstage',
    ]

    await Promise.all([
      ...packages.map((workspace) => $`yarn workspace ${workspace} run clean`),
    ])
  })

prog.command('build', 'Builds all the main packages').action(async () => {
  const packagesToBuild = [
    'backstage',
    '@unseenco/backstage-dataverse',
    '@unseenco/backstage-react',
    '@unseenco/backstage-browser-bundles',
    '@unseenco/backstage-threejs',
    '@unseenco/backstage-gsap',
    '@unseenco/backstage-animejs',
    '@unseenco/backstage-dev-server',
    '@unseenco/backstage-server',
  ]
  async function build() {
    await buildDeclarations()
    await Promise.all(
      packagesToBuild.map(
        (workspace) => $`yarn workspace ${workspace} run build`,
      ),
    )
    await $`yarn workspace @unseenco/backstage run build`
  }

  void build()
})

prog
  .command('release <version>', 'Releases all the main packages to npm')
  .option('--skip-ts', 'Skip emitting typescript declarations')
  .option('--skip-lint', 'Skip typecheck and lint')
  .option(
    '--skip-publish',
    'Stop after committing and tagging; pushing the tag publishes from CI (.github/workflows/publish.yml)',
  )
  .action(async (version, opts) => {
    /**
     * This script publishes all packages to npm.
     *
     * It assigns the same version number to all packages (like lerna's fixed mode).
     **/

    /**
     * All these packages will have the same version from monorepo/package.json
     */
    const packagesWhoseVersionsShouldBump = [
      '.',
      'backstage',
      'backstage/core',
      'backstage/core-lite',
      'backstage/studio',
      'backstage/studio-lite',
      'packages/dataverse',
      'packages/react',
      'packages/browser-bundles',
      'packages/threejs',
      'packages/gsap',
      'packages/animejs',
      'packages/dev-server',
      'packages/backstage',
    ]

    // our packages will check for this env variable to make sure their
    // prepublish script is only called from the `$ cd /path/to/monorepo; yarn run release`
    // @ts-ignore ignore
    process.env.BACKSTAGE_IS_PUBLISHING = true

    async function release() {
      $.verbose = false
      const gitTags = (await $`git tag --list`).toString().split('\n')

      if (typeof version !== 'string') {
        console.error(
          `You need to specify a version, like: $ yarn cli release 1.2.0-rc.4`,
        )
        process.exit(1)
      } else if (
        !version.match(/^[0-9]+\.[0-9]+\.[0-9]+(\-(dev|rc|beta)\.[0-9]+)?$/)
      ) {
        console.error(
          `Use a semver version, like 1.2.3-rc.4. Provided: ${version}`,
        )
        process.exit(1)
      }

      const previousVersion = require('../package.json').version

      if (version === previousVersion) {
        console.error(
          `Version ${version} is already assigned to root/package.json`,
        )
        process.exit(1)
      }

      if (gitTags.some((tag) => tag === version)) {
        console.error(`There is already a git tag for version ${version}`)
        process.exit(1)
      }

      const npmTag = npmTagForVersion(version)
      if (!npmTag) {
        console.log(
          'Invalid version. Currently xx.xx.xx or xx.xx.xx-(dev|rc|beta).xx is allowed',
        )
        process.exit(1)
      }
      console.log('npm tag: ' + npmTag)

      if ((await $`git status -s`).toString().length > 0) {
        console.error(`Git working directory contains uncommitted changes:`)
        $.verbose = true
        await $`git status -s`
        console.log('Commit/stash them and try again.')
        process.exit(1)
      }

      $.verbose = true
      if (opts['skip-lint'] !== true) {
        console.log('Running a typecheck and lint pass')
        await Promise.all([$`yarn run typecheck`, $`yarn run lint:all`])
      } else {
        console.log('Skipping typecheck and lint')
      }

      const skipTypescriptEmit = opts['skip-ts'] === true

      console.log('Assigning versions')
      await writeVersionsToPackageJSONs(version)

      console.log('Building all packages')
      await buildReleasePackages(skipTypescriptEmit)

      // temporarily rolling back the version assignments to make sure they don't show
      // up in `$ git status`. (would've been better to just ignore hese particular changes
      // but i'm lazy)
      await restoreVersions()

      console.log(
        'Checking if the build produced artifacts that must first be comitted to git',
      )
      $.verbose = false
      if ((await $`git status -s`).toString().length > 0) {
        $.verbose = true
        await $`git status -s`
        console.error(`Git directory contains uncommitted changes.`)
        process.exit(1)
      }

      $.verbose = true

      await writeVersionsToPackageJSONs(version)

      console.log('Committing/tagging')

      await $`git add .`
      await $`git commit -m ${version}`
      // Annotated, so `git push --follow-tags` pushes it (lightweight tags
      // are skipped), which is what triggers the CI publish.
      await $`git tag -a ${version} -m ${version}`

      if (opts['skip-publish'] === true) {
        console.log(
          `Tagged ${version}. Push it to publish from CI:\n  git push origin HEAD --follow-tags`,
        )
        return
      }

      console.log('Publishing to npm')
      for (const packageName of packagesToPublish) {
        console.log(
          `Publishing ${packageName} from ${packageDirByName[packageName]}`,
        )
        await publishPackageToNpm(packageName, npmTag)
      }
    }

    void release()

    async function writeVersionsToPackageJSONs(monorepoVersion: string) {
      for (const packagePathRelativeFromRoot of packagesWhoseVersionsShouldBump) {
        const pathToPackage = path.resolve(
          __dirname,
          '../',
          packagePathRelativeFromRoot,
          './package.json',
        )

        const original = JSON.parse(
          fs.readFileSync(pathToPackage, {encoding: 'utf-8'}),
        )

        const newJson = {...original, version: monorepoVersion}
        fs.writeFileSync(
          path.join(pathToPackage),
          JSON.stringify(newJson, undefined, 2),
          {encoding: 'utf-8'},
        )
        await $`prettier --write ${
          packagePathRelativeFromRoot + '/package.json'
        }`
      }
    }

    async function restoreVersions() {
      const wasVerbose = $.verbose
      $.verbose = false
      for (const packagePathRelativeFromRoot of packagesWhoseVersionsShouldBump) {
        const pathToPackageInGit = packagePathRelativeFromRoot + '/package.json'

        await $`git checkout ${pathToPackageInGit}`
      }
      $.verbose = wasVerbose
    }
  })

prog
  .command(
    'publish',
    'Publishes all packages to npm (use after a release that failed at the publish step)',
  )
  .option(
    '--tag <tag>',
    'npm dist-tag (default: from the version, latest for x.y.z, else dev/rc/beta)',
  )
  .option(
    '--from <package>',
    'Start at this package name (for resuming a failed publish)',
  )
  .action(async (opts) => {
    // @ts-ignore ignore
    process.env.BACKSTAGE_IS_PUBLISHING = true

    const version = publishedPackageVersion()
    const npmTag = opts.tag ?? npmTagForVersion(version)
    if (!npmTag) {
      throw new Error(
        `Can't pick an npm dist-tag for version ${version}; pass --tag.`,
      )
    }
    console.log(`Publishing ${version} with npm tag ${npmTag}`)

    let toPublish = packagesToPublish
    if (opts.from) {
      const fromIndex = packagesToPublish.indexOf(opts.from)
      if (fromIndex === -1) {
        throw new Error(
          `Unknown package "${
            opts.from
          }". Expected one of: ${packagesToPublish.join(', ')}`,
        )
      }
      toPublish = packagesToPublish.slice(fromIndex)
    }

    for (const packageName of toPublish) {
      console.log(
        `Publishing ${packageName} from ${packageDirByName[packageName]}`,
      )
      await publishPackageToNpm(packageName, npmTag)
    }
  })

prog
  .command('dev all', 'Starts all services to develop all of the packages')
  .action(async () => {
    await $`yarn workspace playground run serve`
  })

prog.parse(process.argv)
