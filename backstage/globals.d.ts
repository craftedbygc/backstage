interface Window {
  __REDUX_DEVTOOLS_EXTENSION__?: $IntentionalAny
  __IS_VISUAL_REGRESSION_TESTING?: boolean
}

interface NodeModule {
  hot?: {
    accept(path: string, callback: () => void): void
  }
}

interface ProcessEnv {
  NODE_ENV: 'development' | 'production' | 'test'
  // The version of the package, as defined in package.json
  BACKSTAGE_VERSION: string
  // This is set to 'true' when building the playground
  BUILT_FOR_PLAYGROUND: 'true' | 'false'
}

/** `true` in studio-lite / core-lite esbuild entries; `false` in full bundles. */
declare const __BACKSTAGE_LITE__: boolean

/**
 * A Studio CSS module: its class map. The CSS itself is adopted into Studio's
 * shadow root (see backstage/devEnv/cssModules.ts).
 */
declare module '*.module.css' {
  const classes: {readonly [className: string]: string}
  export default classes
}

declare module '*.svg' {
  var s: string
  export default s
}

declare module '*.woff2' {
  const s: string
  export default s
}

declare module '*.png' {
  const s: string
  export default s
}

declare module 'json-touch-patch' {
  type Diff = $FixMe
  const patch: <State>(s: State, diffs: Diff[]) => State
  export default patch
}

declare module 'jiff'
declare module '*.json'

declare module 'propose' {
  const propose: (
    str: string,
    dictionary: string[],
    options?: {threshold?: number; ignoreCase?: boolean},
  ) => string | null
  export default propose
}

// declare module 'inspect.macro' {
//   const inspect: (...vals: $IntentionalAny[]) => void
//   export default inspect
// }

declare module 'timing-function/lib/UnitBezier' {
  export default class UnitBezier {
    constructor(p1x: numbe, p1y: number, p2x: number, p2y: number)
    solve(progression: number, epsilon: number)
    solveSimple(progression: number)
  }
}
declare module 'circular-dependency-plugin'
declare module 'merge-deep'
