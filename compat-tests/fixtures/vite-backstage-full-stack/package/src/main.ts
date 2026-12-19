import gsap from 'gsap'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {
  createRafDriver,
  getProject,
  setCoreRafDriver,
} from '@unseenco/backstage'
import {
  attachGsapSequenceBridge,
  configureBackstageGsap,
} from '@unseenco/backstage/gsap'
import {configureBackstageThreejs} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'

const rafDriver = createRafDriver({name: 'compat-full-stack'})
setCoreRafDriver(rafDriver)

configureBackstageGsap({namespace: 'GSAP'})
configureBackstageThreejs()

// Remote versions: the provider export and the initialize option (the
// endpoint is never called unless Save version or Versions is used).
studio.initialize({
  rafDriver: rafDriver,
  remoteVersions: {
    mode: 'remote',
    provider: httpVersionsProvider({
      endpoint: 'https://versions.example.invalid/v1',
      site: 'compat-full-stack',
    }),
  },
})

const project = getProject('Compat Full Stack')
const sheet = project.sheet('Main')
attachGsapSequenceBridge(sheet)

// Resolves published extension bundle + studio package exports (subpath shims).
if (typeof buildExtension !== 'function') {
  throw new Error(
    'Expected buildExtension from @unseenco/backstage/threejs/extension',
  )
}

gsap.to({value: 0}, {value: 1, duration: 0.001, overwrite: true})
