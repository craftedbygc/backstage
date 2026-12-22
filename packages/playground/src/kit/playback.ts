import {onChange, val} from '@unseenco/backstage'
import type {ISheet} from '@unseenco/backstage'
import type {DemoShell} from './demoShell'

export const prefersReducedMotion = matchMedia(
  '(prefers-reduced-motion: reduce)',
).matches

/**
 * Plays a sheet's sequence when the page opens and adds a Play/Pause button.
 * With reduced motion nothing plays by itself: the page rests at `still`.
 */
export async function addPlayback(
  shell: DemoShell,
  sheet: ISheet,
  {
    loop = false,
    still,
    autoplay = true,
    rate = () => 1,
  }: {
    loop?: boolean
    still?: number
    autoplay?: boolean
    rate?: () => number
  } = {},
) {
  await sheet.project.ready
  const {sequence} = sheet
  const length = () => val(sequence.pointer.length)

  const play = () => {
    if (sequence.position >= length() - 0.01) sequence.position = 0
    void sequence.play({
      iterationCount: loop ? Infinity : 1,
      range: [0, length()],
      rate: rate(),
    })
  }

  const button = shell.addAction(
    'Play',
    () => (val(sequence.pointer.playing) ? sequence.pause() : play()),
    {primary: true},
  )
  onChange(sequence.pointer.playing, (playing) => {
    button.textContent = playing ? 'Pause' : 'Play'
  })

  if (prefersReducedMotion) sequence.position = still ?? length()
  else if (autoplay) play()
  return {play}
}
