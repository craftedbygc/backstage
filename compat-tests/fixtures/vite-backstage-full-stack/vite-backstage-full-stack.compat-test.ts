import {$, cd, path} from '@cspotcode/zx'

const PATH_TO_PACKAGE = path.join(__dirname, `./package`)

describe(`vite-backstage-full-stack`, () => {
  test(`production build succeeds`, async () => {
    cd(PATH_TO_PACKAGE)
    const {exitCode} = await $`npm run build`
    expect(exitCode).toEqual(0)
  })

  test(`vite dependency pre-bundle succeeds`, async () => {
    cd(PATH_TO_PACKAGE)
    const {exitCode} = await $`node scripts/run-vite-optimize.mjs`
    expect(exitCode).toEqual(0)
  })

  test(`published declarations type-check with skipLibCheck: false`, async () => {
    cd(PATH_TO_PACKAGE)
    const {exitCode} = await $`npx --no-install tsc -p tsconfig.typecheck.json`
    expect(exitCode).toEqual(0)
  })

  test(`dev server entry points and the backstage bin resolve`, async () => {
    cd(PATH_TO_PACKAGE)
    const cjs =
      await $`node -e ${`const m = require('@unseenco/backstage/dev-server'); if (typeof m.createDevStateHandler !== 'function') process.exit(1)`}`
    expect(cjs.exitCode).toEqual(0)
    const help = await $`npx --no-install backstage --help`
    expect(help.exitCode).toEqual(0)
    expect(help.stdout).toContain('backstage dev')
  })
})
