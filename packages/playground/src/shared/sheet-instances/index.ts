import {getProject, val} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {prefersReducedMotion} from '../../kit/playback'
import {addRecordObjects, addShopProps} from './props'
import {records} from './records'
import {css, FRAME, PORTRAIT, recordMarkup} from './scene'
import state from './state.json'

/**
 * Sheet instances: `project.sheet('Record', id)` gives every record the same
 * objects, values and keyframes, but its own playhead. Hovering plays that one
 * instance forwards, leaving plays it back.
 *
 * Studio shows the instance without an id, which is the first record: scrub it
 * alone, or change a keyframe and all eight change.
 */
studio.initialize(demoStudio('Sheet instances', httpVersionsProvider))

const project = getProject('Sheet instances', {state})

const shell = mountDemoShell({
  studio,
  title: 'Sheet instances',
  description:
    'Point at a record. All eight are instances of one sheet: Studio edits the first, and the other seven follow.',
  css,
  breakout: 0,
})
const frame = shell.addFrame(FRAME.width, FRAME.height, {portrait: PORTRAIT})

const shelf = records.map((record, i) => {
  frame.element.insertAdjacentHTML('beforeend', recordMarkup(record))
  const element = frame.element.lastElementChild as HTMLButtonElement
  element.style.setProperty('--sleeve', record.sleeve)
  element.style.setProperty('--label', record.label)

  const sheet =
    i === 0 ? project.sheet('Record') : project.sheet('Record', record.id)
  const objects = addRecordObjects(sheet, element)

  const play = (direction: 'normal' | 'reverse') => {
    const {sequence} = sheet
    const length = val(sequence.pointer.length)
    if (prefersReducedMotion) {
      sequence.position = direction === 'normal' ? length : 0
      return
    }
    void sequence.play({
      direction,
      range: [0, length],
      // Records go back faster than they come out.
      rate: direction === 'normal' ? 1 : 1.6,
    })
  }
  element.addEventListener('pointerenter', () => play('normal'))
  element.addEventListener('pointerleave', () => play('reverse'))
  element.addEventListener('focus', () => {
    if (element.matches(':focus-visible')) play('normal')
  })
  element.addEventListener('blur', () => play('reverse'))
  return {element, objects, play}
})

// Studio edits the first record, whichever one was clicked.
for (const {element} of shelf) {
  element.addEventListener('click', () =>
    studio.setSelection([shelf[0].objects[1]]),
  )
}

addShopProps(project.sheet('Shop'), shell, frame.element)

let timers: ReturnType<typeof setTimeout>[] = []
const wave = () => {
  timers.forEach(clearTimeout)
  timers = shelf.flatMap(({element, play}, i) => [
    setTimeout(() => play('normal'), i * 110),
    setTimeout(
      () => {
        if (!element.matches(':hover')) play('reverse')
      },
      i * 110 + 1500,
    ),
  ])
}

void project.ready.then(() => {
  shell.addAction('Play all', wave, {primary: true})
  if (!prefersReducedMotion) setTimeout(wave, 400)
})
