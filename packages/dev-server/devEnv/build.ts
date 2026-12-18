import * as path from 'path'
import {build} from 'esbuild'
import type {BuildOptions} from 'esbuild'

async function createBundles() {
  const pathToPackage = path.join(__dirname, '../')
  const src = (file: string) => path.join(pathToPackage, 'src', file)
  const out = (file: string) => path.join(pathToPackage, 'dist', file)

  const shared: BuildOptions = {
    bundle: true,
    sourcemap: true,
    platform: 'node',
    target: 'node18',
    // The dev server only uses Node built-ins; `vite` is referenced as a type.
    external: ['vite'],
  }

  await Promise.all([
    ...(['index', 'vite'] as const).flatMap((name) => [
      build({
        ...shared,
        entryPoints: [src(`${name}.ts`)],
        outfile: out(`${name}.js`),
        format: 'cjs',
      }),
      build({
        ...shared,
        entryPoints: [src(`${name}.ts`)],
        outfile: out(`${name}.mjs`),
        format: 'esm',
      }),
    ]),
    build({
      ...shared,
      entryPoints: [src('cli.ts')],
      outfile: out('cli.js'),
      format: 'cjs',
      banner: {js: '#!/usr/bin/env node'},
    }),
  ])
}

void createBundles()
