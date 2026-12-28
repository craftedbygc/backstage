import {privateAPI, setPrivateAPI} from '@unseenco/backstage/privateAPIs'
import {defer} from '@unseenco/backstage-shared/utils/defer'
import type Sequence from './Sequence'
import type {IPlaybackDirection, IPlaybackRange} from './Sequence'
import type {
  GsapClipTrack,
  Keyframe,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {notify} from '@unseenco/backstage-shared/notify'
import type {IRafDriver} from '@unseenco/backstage/rafDrivers'

/** Public API for a sheet's animation sequence (playback and playhead). */
export interface ISequence {
  /** Discriminator for Backstage.js public sequence instances. */
  readonly type: 'Backstage_Sequence_PublicAPI'

  /**
   * Starts playback of a sequence.
   * Returns a promise that either resolves to true when the playback completes,
   * or resolves to false if playback gets interrupted (for example by calling sequence.pause())
   *
   * @returns A promise that resolves to `true` when the playback is finished, or to `false` if it is interrupted
   *
   * @example
   * Usage:
   * ```ts
   * // plays the sequence from the current position to sequence.length
   * sheet.sequence.play()
   *
   * // plays the sequence at 2.4x speed
   * sheet.sequence.play({rate: 2.4})
   *
   * // plays the sequence from second 1 to 4
   * sheet.sequence.play({range: [1, 4]})
   *
   * // plays the sequence 4 times
   * sheet.sequence.play({iterationCount: 4})
   *
   * // plays the sequence in reverse
   * sheet.sequence.play({direction: 'reverse'})
   *
   * // plays the sequence back and forth forever (until interrupted)
   * sheet.sequence.play({iterationCount: Infinity, direction: 'alternateReverse'})
   *
   * // plays the sequence and logs "done" once playback is finished
   * sheet.sequence.play().then(() => console.log('done'))
   * ```
   */
  play(conf?: {
    /**
     * The number of times the animation must run. Must be an integer larger
     * than 0. Defaults to 1. Pick Infinity to run forever
     */
    iterationCount?: number
    /**
     * Limits the range to be played. Default is [0, sequence.length]
     */
    range?: IPlaybackRange
    /**
     * The playback rate. Defaults to 1. Choosing 2 would play the animation
     * at twice the speed.
     */
    rate?: number
    /**
     * The direction of the playback. Similar to CSS's animation-direction
     */
    direction?: IPlaybackDirection

    /**
     * Optionally provide a rafDriver to use for the playback. It'll default to
     * the core driver if not provided, which is a `requestAnimationFrame()` driver.
     * Learn how to use `rafDriver`s [from the docs](https://backstage.unseen.co/docs/guide/build/advanced#rafdrivers).
     */
    rafDriver?: IRafDriver
  }): Promise<boolean>

  /**
   * Pauses the currently playing animation
   */
  pause(): void

  /**
   * The current position of the playhead.
   * In a time-based sequence, this represents the current time in seconds.
   */
  position: number

  /**
   * A Pointer to the sequence's inner state.
   *
   * @remarks
   * As with any Pointer, you can use this with {@link onChange | onChange()} to listen to its value changes
   * or with {@link val | val()} to read its current value.
   *
   * @example Usage
   * ```ts
   * import {onChange, val} from '@unseenco/backstage'
   *
   * // let's assume `sheet` is a sheet
   * const sequence = sheet.sequence
   *
   * onChange(sequence.pointer.length, (len) => {
   *   console.log("Length of the sequence changed to:", len)
   * })
   *
   * onChange(sequence.pointer.position, (position) => {
   *   console.log("Position of the sequence changed to:", position)
   * })
   *
   * onChange(sequence.pointer.playing, (playing) => {
   *   console.log(playing ? 'playing' : 'paused')
   * })
   *
   * // we can also read the current value of the pointer
   * console.log('current length is', val(sequence.pointer.length))
   * ```
   */
  pointer: Pointer<{
    playing: boolean
    length: number
    position: number
  }>

  /**
   * Given a property, returns a list of keyframes that affect that property.
   *
   * @example
   * Usage:
   * ```ts
   * // let's assume `sheet` is a sheet and obj is one of its objects
   * const keyframes = sheet.sequence.getKeyframes(obj.pointer.x)
   * console.log(keyframes) // an array of keyframes
   * ```
   */
  getKeyframes(prop: Pointer<{}>): Keyframe[]

  /**
   * Returns GSAP clip tracks on the active sequence variant for all objects.
   */
  getGsapClips(): Array<{
    objectKey: string
    trackId: SequenceTrackId
    clip: GsapClipTrack
  }>
}

export default class BackstageSequence implements ISequence {
  get type(): 'Backstage_Sequence_PublicAPI' {
    return 'Backstage_Sequence_PublicAPI'
  }

  /**
   * @internal
   */
  constructor(sheet: Sequence) {
    setPrivateAPI(this, sheet)
  }

  play(
    conf?: Partial<{
      iterationCount: number
      range: IPlaybackRange
      rate: number
      direction: IPlaybackDirection
      rafDriver: IRafDriver
    }>,
  ): Promise<boolean> {
    const priv = privateAPI(this)
    if (priv._project.isReady()) {
      const ticker = conf?.rafDriver
        ? privateAPI(conf.rafDriver).ticker
        : getCoreTicker()
      return priv.play(conf ?? {}, ticker)
    } else {
      if (process.env.NODE_ENV !== 'production') {
        notify.warning(
          "Sequence can't be played",
          'You seem to have called `sequence.play()` before the project has finished loading.\n\n' +
            'This would **not** a problem in production when using `@unseenco/backstage`, since Backstage.js loads instantly in core mode. ' +
            "However, when using `@unseenco/backstage/studio`, it takes a few milliseconds for it to load your project's state, " +
            `before which your sequences cannot start playing.\n` +
            `\n` +
            'To fix this, simply defer calling `sequence.play()` until after the project is loaded, like this:\n\n' +
            '```\n' +
            `project.ready.then(() => {\n` +
            `  sequence.play()\n` +
            `})\n` +
            '```',
          [
            {
              url: 'https://backstage.unseen.co/docs/api/backstage-core#project.ready',
              title: 'Project.ready',
            },
          ],
        )
      }
      const d = defer<boolean>()
      d.resolve(true)
      return d.promise
    }
  }

  pause() {
    privateAPI(this).pause()
  }

  get position() {
    return privateAPI(this).position
  }

  set position(position: number) {
    privateAPI(this).position = position
  }

  getKeyframes(prop: Pointer<any>): Keyframe[] {
    return privateAPI(this).getKeyframesOfSimpleProp(prop)
  }

  getGsapClips(): Array<{
    objectKey: string
    trackId: SequenceTrackId
    clip: GsapClipTrack
  }> {
    return privateAPI(this).getGsapClips()
  }

  get pointer(): ISequence['pointer'] {
    return privateAPI(this).pointer
  }
}
