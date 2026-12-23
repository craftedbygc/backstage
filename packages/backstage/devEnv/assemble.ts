import fs from 'node:fs'
import path from 'node:path'
import {bundleDeclarations} from '../../../backstage/devEnv/declarations-bundler/bundleDeclarations'
import {buildPackageDocs} from './packageDocs'
import {projectStateSchema} from '../../dev-server/src/stateSchema'

const packageRoot = path.join(__dirname, '..')
const monorepoRoot = path.join(packageRoot, '../..')

type DistCopy = {
  from: string
  to: string
  /**
   * For packages whose `tsc` output is one `.d.ts` per source file: the
   * published entry points (output name → emitted declaration, relative to
   * `from`) and the specifiers they provide. Their declarations are bundled
   * instead of copied, so deep monorepo imports are inlined and test
   * declarations don't ship.
   */
  declarations?: {entries: Record<string, string>; provides: string[]}
}

const distCopies: DistCopy[] = [
  // Declarations already bundled by `backstage` build:ts.
  {from: 'backstage/core/dist', to: 'dist/core'},
  {from: 'backstage/core-lite/dist', to: 'dist/core-lite'},
  {from: 'backstage/studio/dist', to: 'dist/studio'},
  {from: 'backstage/studio-lite/dist', to: 'dist/studio-lite'},
  {
    from: 'packages/dataverse/dist',
    to: 'dist/dataverse',
    declarations: {
      entries: {index: 'index.d.ts'},
      provides: ['@unseenco/backstage/dataverse'],
    },
  },
  {
    from: 'packages/react/dist',
    to: 'dist/react',
    declarations: {
      entries: {index: 'index.d.ts'},
      provides: ['@unseenco/backstage/react'],
    },
  },
  {
    from: 'packages/threejs/dist',
    to: 'dist/threejs',
    declarations: {
      entries: {
        index: 'index.d.ts',
        extension: 'extension.d.ts',
        r3f: 'r3f.d.ts',
      },
      provides: [
        '@unseenco/backstage/threejs',
        '@unseenco/backstage/threejs/extension',
        '@unseenco/backstage/threejs/r3f',
      ],
    },
  },
  {
    from: 'packages/gsap/dist',
    to: 'dist/gsap',
    declarations: {
      entries: {index: 'index.d.ts'},
      provides: ['@unseenco/backstage/gsap'],
    },
  },
  {
    from: 'packages/animejs/dist',
    to: 'dist/animejs',
    declarations: {
      entries: {index: 'index.d.ts'},
      provides: ['@unseenco/backstage/animejs'],
    },
  },
  {
    from: 'packages/dev-server/dist',
    to: 'dist/dev-server',
    declarations: {
      entries: {index: 'index.d.ts', vite: 'vite.d.ts'},
      provides: [
        '@unseenco/backstage/dev-server',
        '@unseenco/backstage/dev-server/vite',
      ],
    },
  },
  {from: 'packages/browser-bundles/dist', to: 'dist/browser-bundles'},
]

const isDeclarationFile = (file: string) => /\.d\.(m|c)?ts(\.map)?$/.test(file)
const isTestDeclaration = (file: string) =>
  /\.test\.d\.(m|c)?ts(\.map)?$/.test(file)

async function copyDist({from, to, declarations}: DistCopy) {
  const absFrom = path.join(monorepoRoot, from)
  const absTo = path.join(packageRoot, to)
  if (!fs.existsSync(absFrom)) {
    throw new Error(
      `Missing build output at ${from}. Run component builds before backstage assemble.`,
    )
  }
  fs.rmSync(absTo, {recursive: true, force: true})
  fs.cpSync(absFrom, absTo, {
    recursive: true,
    filter: (src) => {
      if (isTestDeclaration(src)) return false
      return !(declarations && isDeclarationFile(src))
    },
  })
  if (declarations) {
    await bundleDeclarations({
      input: Object.fromEntries(
        Object.entries(declarations.entries).map(([name, file]) => [
          name,
          path.join(absFrom, file),
        ]),
      ),
      provides: declarations.provides,
      outDir: absTo,
    })
  }
  console.log(
    `  copied ${from} → ${to}${declarations ? ' (declarations bundled)' : ''}`,
  )
}

function copyLicenseFiles() {
  const licenseCopies = [
    ['backstage/core/LICENSE', 'LICENSE-APACHE-CORE'],
    ['packages/dataverse/LICENSE', 'LICENSE-APACHE-DATAVERSE'],
    ['packages/react/LICENSE', 'LICENSE-APACHE-REACT'],
    ['backstage/studio/LICENSE', 'LICENSE-AGPL-STUDIO'],
    ['packages/threejs/LICENSE', 'LICENSE-AGPL-THREEJS'],
    ['packages/gsap/LICENSE', 'LICENSE-AGPL-GSAP'],
    ['packages/animejs/LICENSE', 'LICENSE-AGPL-ANIMEJS'],
    ['packages/dev-server/LICENSE', 'LICENSE-AGPL-DEV-SERVER'],
    ['packages/browser-bundles/LICENSE', 'LICENSE-BROWSER-BUNDLES'],
  ]
  for (const [from, name] of licenseCopies) {
    const absFrom = path.join(monorepoRoot, from)
    if (fs.existsSync(absFrom)) {
      fs.copyFileSync(absFrom, path.join(packageRoot, name))
    }
  }
  const readmeLicense = path.join(packageRoot, 'LICENSE')
  if (!fs.existsSync(readmeLicense)) {
    fs.writeFileSync(
      readmeLicense,
      `This package bundles multiple Backstage.js components under different licenses.\nSee LICENSE-* files in this directory.\n`,
    )
  }
}

function copyRootReadme() {
  const from = path.join(monorepoRoot, 'README.md')
  if (!fs.existsSync(from)) {
    throw new Error(
      'Missing monorepo root README.md. Expected at repository root.',
    )
  }
  // Relative links resolve on GitHub but not on npm or in node_modules.
  const relativeLink = /\]\((?!https?:|#|mailto:)[^)]+\)/.exec(
    fs.readFileSync(from, 'utf8'),
  )
  if (relativeLink) {
    throw new Error(
      `README.md ships in the npm package, so its links must be absolute. Found ${relativeLink[0]}`,
    )
  }
  fs.copyFileSync(from, path.join(packageRoot, 'README.md'))
  console.log('  copied README.md from monorepo root')
}

/** `@unseenco/backstage/schema/project-state.json`, for editors and agents. */
function writeStateSchema() {
  const out = path.join(packageRoot, 'dist/schema/project-state.schema.json')
  fs.mkdirSync(path.dirname(out), {recursive: true})
  fs.writeFileSync(out, JSON.stringify(projectStateSchema, null, 2) + '\n')
  console.log('  wrote dist/schema/project-state.schema.json')
}

async function main() {
  console.log('Assembling @unseenco/backstage dist…')
  for (const copy of distCopies) {
    await copyDist(copy)
  }
  copyLicenseFiles()
  copyRootReadme()
  writeStateSchema()
  buildPackageDocs({
    monorepoRoot,
    packageRoot,
    version: JSON.parse(
      fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'),
    ).version,
  })
  console.log('Backstage assemble complete.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
