import type {
  RemoteVersionsProvider,
  StudioTheme,
} from '@unseenco/backstage/studio'
import {isEmbed, prepareEmbed} from './embed'

/**
 * The access key of the versions server inside `yarn playground`
 * (`devEnv/versionsServerPlugin.ts`). A real app never puts a key in its code.
 */
export const LOCAL_VERSIONS_KEY =
  'bs_site_playground_demokeydemokeydemokeydemokey0000'

/** Another versions server, such as Unseen's hosted one on the deployed site. */
export const hostedEndpoint: string | undefined =
  import.meta.env.VITE_BACKSTAGE_VERSIONS_ENDPOINT || undefined

export const versionsEndpoint =
  hostedEndpoint ?? `${location.origin}/__versions/v1`

export const versionsSite: string =
  import.meta.env.VITE_BACKSTAGE_VERSIONS_SITE || 'playground'

/** A production build with no server configured has nowhere to save versions. */
export const hasVersionsServer = import.meta.env.DEV || !!hostedEndpoint

/** `dev` adds the merge tools. `?mode=remote` and `?mode=dev` pick a side. */
export function versionsMode(
  fallback: 'dev' | 'remote' = import.meta.env.DEV ? 'dev' : 'remote',
) {
  const mode = new URLSearchParams(location.search).get('mode')
  return mode === 'dev' || mode === 'remote' ? mode : fallback
}

/** `?theme={"accent":"#5b6cff"}` shows a demo with a Studio theme. */
function themeFromUrl(): {theme?: StudioTheme} {
  const theme = new URLSearchParams(location.search).get('theme')
  if (!theme) return {}
  try {
    return {theme: JSON.parse(theme)}
  } catch {
    console.warn('?theme= isn’t valid JSON, so it was ignored.')
    return {}
  }
}

type CreateProvider = (opts: {
  endpoint: string
  site: string
  devKey?: string
}) => RemoteVersionsProvider

/**
 * Options for `studio.initialize()` that every demo uses.
 *
 * `projectId` must be the id the demo gives `getProject()`, and no other demo
 * may use it. The versions server files versions under the project id, and the
 * browser keeps each demo's edits under its own storage key, so demos can't
 * overwrite each other, even in two tabs at once.
 *
 * `httpVersionsProvider` is passed in rather than imported, so the same code
 * serves `studio` and `studio-lite`.
 */
export function demoStudio(
  projectId: string,
  httpVersionsProvider: CreateProvider,
  {
    askForKey = false,
    mode = versionsMode(),
    instead,
    tour = false,
  }: {
    askForKey?: boolean
    mode?: 'dev' | 'remote'
    /** Keeps versions here, with no versions server. */
    instead?: RemoteVersionsProvider
    /**
     * Offers Studio's tour on a first visit. Off, since every demo has its own
     * storage and would offer it again. `?backstage-tour` works in all of them.
     */
    tour?: boolean
  } = {},
) {
  // No saved versions in a docs page.
  if (isEmbed) {
    return {
      persistenceKey: prepareEmbed(projectId),
      tour: false,
      ...themeFromUrl(),
    }
  }
  const provider =
    instead ??
    (hasVersionsServer
      ? httpVersionsProvider({
          endpoint: versionsEndpoint,
          site: versionsSite,
          ...(!hostedEndpoint && !askForKey && {devKey: LOCAL_VERSIONS_KEY}),
        })
      : undefined)
  return {
    ...themeFromUrl(),
    persistenceKey: `playground/${projectId}`,
    tour,
    ...(provider && {remoteVersions: {mode, provider}}),
  }
}
