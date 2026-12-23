## Bundling typescript declarations

The stuff in this folder are responsible for producing the `.d.ts` declaration
files we publish.

`yarn workspace backstage run build:ts` produces them in two steps:

1. `tsc --build` emits a `.d.ts` file for every module to
   `backstage/.temp/declarations`.
2. `bundleBackstage.ts` bundles those into the `dist/` folders of core,
   core-lite, studio and studio-lite, with
   [rollup-plugin-dts](https://github.com/Swatinem/rollup-plugin-dts).

The rules are in `bundleDeclarations.ts`, which `packages/backstage` also uses
for the other packages.
