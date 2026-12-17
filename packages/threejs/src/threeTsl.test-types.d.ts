// Types for `three/tsl` under `moduleResolution: "node"`, which ignores the
// `exports` map in @types/three. Only tests import `three/tsl`; package source
// must not (see AGENTS.md).
declare module 'three/tsl' {
  export * from 'three/src/Three.TSL.js'
}
