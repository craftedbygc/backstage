/**
 * Type-only check of the published declarations, compiled with
 * `skipLibCheck: false` (see `tsconfig.typecheck.json`). If an entry point's
 * declarations failed to resolve, the imports below would be `any` and the
 * `@ts-expect-error` lines and `NotAny` checks would fail.
 */
import {getProject, types, val} from '@unseenco/backstage'
import type {IProject, ISheet} from '@unseenco/backstage'
import studio, {definePane} from '@unseenco/backstage/studio'
import type {IStudio} from '@unseenco/backstage/studio'
import {configureBackstageGsap} from '@unseenco/backstage/gsap'
import {registerAnimeAnimation} from '@unseenco/backstage/animejs'
import {autoAddObject} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'
import {createLenisScrollDriver} from '@unseenco/backstage/lenis'
import {controls, describeProps} from '@unseenco/backstage/controls'
import {createControl} from '@unseenco/backstage/controls/elements'
import {isStudioRequested} from '@unseenco/backstage/studio-requested'
import {getProject as getLiteProject} from '@unseenco/backstage/core-lite'
import liteStudio from '@unseenco/backstage/studio-lite'
import {prism} from '@unseenco/backstage/dataverse'

type IsAny<T> = 0 extends 1 & T ? true : false
type NotAny<T> = IsAny<T> extends true ? never : true

const project = getProject('Typecheck')
const sheet = project.sheet('Main')
const obj = sheet.object('Box', {
  opacity: types.number(1, {range: [0, 1]}),
  label: 'hello',
  position: {x: 0, y: 0},
})

export const checks: Array<true> = [
  true as NotAny<typeof project>,
  true as NotAny<typeof sheet>,
  true as NotAny<typeof obj>,
  true as NotAny<typeof obj.value>,
  true as NotAny<typeof studio>,
  true as NotAny<typeof configureBackstageGsap>,
  true as NotAny<typeof registerAnimeAnimation>,
  true as NotAny<typeof autoAddObject>,
  true as NotAny<typeof buildExtension>,
  true as NotAny<typeof controls>,
  true as NotAny<typeof describeProps>,
  true as NotAny<typeof createControl>,
  true as NotAny<typeof isStudioRequested>,
  true as NotAny<typeof createLenisScrollDriver>,
  true as NotAny<typeof getLiteProject>,
  true as NotAny<typeof liteStudio>,
  true as NotAny<typeof prism>,
]

export const typedProject: IProject = project
export const typedSheet: ISheet = sheet
export const typedStudio: IStudio = studio

const opacity: number = obj.value.opacity
const label: string = obj.value.label
const x: number = obj.value.position.x
// @ts-expect-error opacity is a number, not a string
const wrongOpacity: string = obj.value.opacity
export const values = [opacity, label, x, wrongOpacity, val(obj.props.opacity)]

const panel = controls([obj.props])
panel.set(obj.props.opacity, 0.5)
panel.set(obj.props.position, {x: 1})
// @ts-expect-error opacity is a number, not a string
panel.set(obj.props.opacity, 'half')

const panelElement = document.createElement('bs-panel')
panelElement.controls = panel
panelElement.theme = {accent: '#5b6cff', dark: {panel: '#111'}}
// @ts-expect-error a radius is a number of px
panelElement.theme = {radius: '4px'}

obj.onValuesChange((values) => {
  const next: number = values.opacity
  // @ts-expect-error there is no such prop
  values.missing
  return next
})

void sheet.sequence.play({iterationCount: 1, range: [0, 1]})
// @ts-expect-error rate must be a number
void sheet.sequence.play({rate: 'fast'})

studio.initialize()
studio.transaction(({set}) => {
  set(obj.props.opacity, 0.5)
})
studio.extend({
  id: 'typecheck-extension',
  toolbars: {},
})
// @ts-expect-error an extension needs an id
studio.extend({toolbars: {}})

studio.extend({
  id: 'typecheck-panes',
  panes: [
    definePane({
      class: 'typecheck-pane',
      defaultState: {query: '', count: 0},
      mount({node, pane}) {
        const query: string = pane.state.query
        // @ts-expect-error count is a number
        pane.setState({count: 'many'})
        node.textContent = query
        const remove: () => void = studio.ui.renderProp(
          obj.props.position.x,
          node,
        )
        return remove
      },
    }),
  ],
  toolbars: {
    global(set) {
      set([{type: 'Pane', pane: 'typecheck-pane'}])
      return () => {}
    },
  },
})
studio.panes.open('typecheck-pane', {title: 'Typecheck'})
