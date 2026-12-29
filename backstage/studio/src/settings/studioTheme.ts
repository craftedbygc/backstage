import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import {readStudioTheme} from '@unseenco/backstage-shared/devServerProtocol'
import type {StudioTheme} from '@unseenco/backstage-shared/devServerProtocol'
import {isLocalPage} from '@unseenco/backstage/studio/devServer/devServerClient'
import {
  applyStudioTheme,
  themeColorScheme,
  themeContrastProblems,
} from '@unseenco/backstage/studio/styles/theme'

const themes = new Atom<{code?: StudioTheme; inUse: StudioTheme}>({inUse: {}})

/**
 * The theme passed to `studio.initialize`. It replaces the config file's, which
 * `undefined` brings back.
 */
export function setCodeTheme(value: unknown): void {
  if (value === undefined) {
    themes.setByPointer((p) => p.code, undefined)
    return
  }
  const {theme, problems} = readStudioTheme(value)
  if (problems.length > 0) {
    console.warn(
      `studio.initialize(): part of the theme was ignored.\n${problems.join('\n')}`,
    )
  }
  themes.setByPointer((p) => p.code, theme)
}

/** The theme from code, for the settings store. Reactive in a prism. */
export const codeTheme = prism(() => val(themes.pointer.code))

/** The theme Studio shows; an empty one when there is none. */
export const studioTheme = prism(() => val(themes.pointer.inUse))

/** The colour mode the theme keeps Studio in, if it does. */
export const lockedColorScheme = prism(() =>
  themeColorScheme(studioTheme.getValue()),
)

let checked = '{}'

/** Shows a theme. For the settings store, which knows which one. */
export function showTheme(theme: StudioTheme): void {
  themes.setByPointer((p) => p.inUse, theme)
  applyStudioTheme(theme)

  // People who only edit can't do anything about it.
  if (!isLocalPage()) return
  const key = JSON.stringify(theme)
  if (key === checked) return
  checked = key
  const problems = themeContrastProblems(theme)
  if (problems.length > 0) {
    console.warn(
      `Backstage: parts of Studio's theme are hard to read (WCAG AA).\n${problems.join('\n')}`,
    )
  }
}
