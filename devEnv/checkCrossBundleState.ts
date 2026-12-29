/**
 * CI guard for state that published bundles share: `backstage/shared`'s mutable
 * state between core and gsap, and objects between core (or core-lite) and
 * controls. Also keeps controls small, since visitors download it.
 * Run after `yarn cli build` from the repo root.
 */
import fs from 'fs'
import path from 'path'
import {gzipSync} from 'zlib'
import * as esbuild from 'esbuild'

const repoRoot = path.join(__dirname, '..')
const coreEntry = path.join(repoRoot, 'packages/backstage/dist/core/index.js')
const gsapEntry = path.join(repoRoot, 'packages/backstage/dist/gsap/index.js')

const revisionGlobalKey =
  '__unseenco_backstage_gsap_studio_registry_revision_v1__'

function readRegistryRevision(): number {
  const atom = (
    globalThis as typeof globalThis & {
      [revisionGlobalKey]?: {get: () => number}
    }
  )[revisionGlobalKey]
  if (!atom || typeof atom.get !== 'function') {
    throw new Error(
      `Expected gsap studio registry revision Atom at globalThis.${revisionGlobalKey}`,
    )
  }
  return atom.get()
}

const CONTROLS_MAX_KIB = 5
/** `controls` and the ready-made elements together. */
const CONTROLS_WITH_ELEMENTS_MAX_KIB = 15

function gzippedKib(file: string): number {
  const {code} = esbuild.transformSync(fs.readFileSync(file, 'utf8'), {
    minify: true,
  })
  return gzipSync(code).byteLength / 1024
}

function checkSize(name: string, kib: number, max: number): void {
  if (kib > max) {
    throw new Error(
      `${name} is ${kib.toFixed(1)} KiB gzipped, over ${max}. Does it import core?`,
    )
  }
  console.log(`${name}: ok (${kib.toFixed(1)} KiB gzipped)`)
}

function checkControls(): void {
  const dist = path.join(repoRoot, 'packages/backstage/dist')
  const file = path.join(dist, 'core/controls.js')
  const {controls} = require(file) as {
    controls: (props: unknown[]) => {
      set(prop: unknown, value: unknown): void
    }
  }
  for (const name of ['core', 'core-lite']) {
    const {getProject} = require(path.join(dist, name, 'index.js')) as {
      getProject: (id: string) => {
        sheet(id: string): {
          object(
            key: string,
            props: {size: number},
          ): {props: {size: unknown}; value: {size: number}}
        }
      }
    }
    const orb = getProject('Controls check').sheet('A').object('Orb', {size: 1})
    controls([orb.props.size]).set(orb.props.size, 2)
    if (orb.value.size !== 2) {
      throw new Error(`controls() doesn't change objects of ${name}`)
    }
  }

  const elementsFile = path.join(dist, 'core/controls-elements.js')
  // Defines nothing here, but has to load on a server.
  require(elementsFile)

  const size = gzippedKib(file)
  checkSize('controls', size, CONTROLS_MAX_KIB)
  checkSize(
    'controls with its elements',
    size + gzippedKib(elementsFile),
    CONTROLS_WITH_ELEMENTS_MAX_KIB,
  )
}

function main(): void {
  checkControls()

  const core = require(coreEntry) as {
    getActivePageScrollContext: () => {axis?: string}
  }
  const gsap = require(gsapEntry) as {
    configureBackstageGsap: (config: {
      pageScroll?: {axis?: 'vertical' | 'horizontal'}
    }) => void
    registerAnimationInRegistry: (entry: {
      id: string
      label: string
      animation: {
        totalDuration?: () => number
        duration?: () => number
        pause?: () => void
      }
    }) => void
  }

  if (core.getActivePageScrollContext().axis !== 'vertical') {
    throw new Error(
      'Expected default page scroll axis vertical before configuration',
    )
  }

  gsap.configureBackstageGsap({pageScroll: {axis: 'horizontal'}})

  const axis = core.getActivePageScrollContext().axis
  if (axis !== 'horizontal') {
    throw new Error(
      `Page scroll axis not shared across bundles: core saw "${axis}" after gsap set horizontal`,
    )
  }

  const revisionBefore = readRegistryRevision()
  gsap.registerAnimationInRegistry({
    id: 'cross-bundle-check',
    label: 'check',
    animation: {
      totalDuration: () => 0,
      duration: () => 0,
      pause: () => {},
    },
  })
  const revisionAfter = readRegistryRevision()
  if (revisionAfter !== revisionBefore + 1) {
    throw new Error(
      `GSAP studio registry revision not shared across bundles: before=${revisionBefore} after=${revisionAfter}`,
    )
  }

  console.log('checkCrossBundleState: ok')
}

main()
