import {data} from './demos.data'

const previews = import.meta.glob<string>(
  '../../../packages/playground/src/shared/*/preview.jpg',
  {eager: true, query: '?url', import: 'default'},
)

export const demos = data

// `yarn docs:dev` uses a running `yarn playground`; the site has its own.
export const playgroundUrl: string = import.meta.env.DEV
  ? (import.meta.env.VITE_PLAYGROUND_URL ?? 'http://localhost:8082/')
  : '/playground/'

export function findDemo(name: string) {
  const found = data.find((d) => d.name === name)
  if (!found) throw new Error(`No playground demo named "${name}"`)
  return found
}

export const previewOf = (name: string): string | undefined =>
  previews[`../../../packages/playground/src/shared/${name}/preview.jpg`]
