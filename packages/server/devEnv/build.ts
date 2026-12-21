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
    target: 'es2020',
  }

  await Promise.all([
    // The handler and storage only use web APIs (fetch Request/Response, Web
    // Crypto), so the same bundle runs on Node 18+, Cloudflare Workers and Deno.
    build({
      ...shared,
      platform: 'neutral',
      entryPoints: [src('index.ts')],
      outfile: out('index.mjs'),
      format: 'esm',
    }),
    // Cloudflare Worker entry (D1, R2, the relay and the connector). The
    // OAuth library imports the Workers runtime's own module, which only
    // exists there, and 'neutral' needs to be told where a package's code is.
    build({
      ...shared,
      platform: 'neutral',
      mainFields: ['module', 'main'],
      external: ['cloudflare:*'],
      entryPoints: [src('worker.ts')],
      outfile: out('worker.mjs'),
      format: 'esm',
    }),
    build({
      ...shared,
      platform: 'node',
      entryPoints: [src('index.ts')],
      outfile: out('index.js'),
      format: 'cjs',
    }),
    build({
      ...shared,
      platform: 'node',
      target: 'node18',
      entryPoints: [src('node.ts')],
      outfile: out('node.js'),
      format: 'cjs',
    }),
    build({
      ...shared,
      platform: 'node',
      target: 'node18',
      entryPoints: [src('cli.ts')],
      outfile: out('cli.js'),
      format: 'cjs',
      banner: {js: '#!/usr/bin/env node'},
    }),
  ])
}

void createBundles()
