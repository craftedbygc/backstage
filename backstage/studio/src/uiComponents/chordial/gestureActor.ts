import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import {basicFSM} from '@unseenco/backstage-shared/utils/basicFSM'
import type {
  DragHandlers,
  DragOpts,
} from '@unseenco/backstage/studio/uiComponents/useDrag'
import {
  DRAG_DETECTION_DISTANCE_THRESHOLD,
  MouseButton,
  didPointerLockCauseMovement,
} from '@unseenco/backstage/studio/uiComponents/useDrag'
import {isSafari} from '@unseenco/backstage/studio/uiComponents/isSafari'
import type {CapturedPointer} from '@unseenco/backstage/studio/UIRoot/PointerCapturing'
import {createPointerCapturing} from '@unseenco/backstage/studio/UIRoot/PointerCapturing'
import type {ChodrialElement, ChordialOpts} from './chordialInternals'
import {findChodrialByDomNode} from './chordialInternals'

export const gestureActor = basicFSM<
  | {type: 'mousedown'; mouseEvent: MouseEvent}
  | {type: 'mouseup'; mouseEvent: MouseEvent}
  | {type: 'mousemove'; mouseEvent: MouseEvent}
  | {type: 'click'; mouseEvent: MouseEvent},
  undefined | ChodrialElement
>((t) => {
  function idle() {
    t('idle', undefined, (e) => {
      switch (e.type) {
        case 'click':
          {
            const el = findChodrialByDomNode(e.mouseEvent.target)
            if (!el) return
            const {invoke} = el.atom.get().optsFn()
            if (!invoke) return
            invoke({type: 'MouseEvent', event: e.mouseEvent})
          }
          break
        case 'mousedown':
          {
            const el = findChodrialByDomNode(e.mouseEvent.target)
            if (!el) return
            const opts = el.atom.get().optsFn()
            const {drag} = opts
            if (!drag || drag.disabled === true) return

            // defensively release
            // TIODO
            // capturedPointerRef.current?.release()
            const acceptedButtons: MouseButton[] = drag.buttons ?? [
              MouseButton.Left,
            ]

            if (!acceptedButtons.includes(e.mouseEvent.button)) return

            const dragHandlers = drag.onDragStart(e.mouseEvent)

            if (dragHandlers === false) {
              // we should ignore the gesture
              return
            }

            // need to capture pointer after we know the provided handler wants to handle drag start
            const capturedPointer =
              createPointerCapturing('Drag').capturing.capturePointer(
                'dragStart',
              )

            if (!drag.dontBlockMouseDown) {
              e.mouseEvent.stopPropagation()
              e.mouseEvent.preventDefault()
            }

            beforeDetected(
              el,
              opts,
              drag,
              e.mouseEvent,
              dragHandlers,
              0,
              capturedPointer,
            )
          }
          break
        default:
          break
      }
    })
  }

  function handleMouseup(
    opts: ChordialOpts,
    dragOpts: DragOpts,
    e: MouseEvent,
    handlers: DragHandlers,
    dragHappened: boolean,
    capturedPointer?: CapturedPointer,
  ) {
    capturedPointer?.release()
    if (dragOpts.shouldPointerLock && !isSafari) document.exitPointerLock()
    handlers.onDragEnd?.(dragHappened, e)

    // ensure that the window is focused after a successful drag
    // this fixes an issue where after dragging something like the playhead
    // through an iframe, you can immediately hit [space] and the animation
    // will play, even if you hadn't been focusing in the iframe at the start
    // of the drag.
    // Fixes https://linear.app/backstage/issue/P-177/beginners-scrubbing-the-playhead-from-within-an-iframe-then-[space]
    window.focus()

    if (!dragHappened) {
      handlers.onClick?.(e)
      opts.invoke?.({type: 'MouseEvent', event: e})
    }
    idle()
  }

  function beforeDetected(
    el: ChodrialElement,
    opts: ChordialOpts,
    dragOpts: DragOpts,
    mousedownEvent: MouseEvent,
    handlers: DragHandlers,
    originalTotalDistanceMoved: number,
    capturedPointer: CapturedPointer,
  ) {
    t('beforeDetected', el, (e) => {
      switch (e.mouseEvent.type) {
        case 'mouseup':
          handleMouseup(
            opts,
            dragOpts,
            e.mouseEvent,
            handlers,
            false,
            capturedPointer,
          )

          break
        case 'mousemove':
          const isPointerLockUsed = dragOpts.shouldPointerLock && !isSafari

          if (
            didPointerLockCauseMovement(e.mouseEvent, {
              detected: false,
            })
          )
            return

          const totalDistanceMoved =
            originalTotalDistanceMoved +
            Math.abs(e.mouseEvent.movementY) +
            Math.abs(e.mouseEvent.movementX)

          if (totalDistanceMoved > DRAG_DETECTION_DISTANCE_THRESHOLD) {
            if (isPointerLockUsed) {
              void el.target!.requestPointerLock()
            }

            const stuff = {
              // detected: true,
              dragMovement: {x: 0, y: 0},
              dragEventCount: 0,
            }

            afterDetected(
              el,
              opts,
              dragOpts,
              mousedownEvent,
              handlers,
              totalDistanceMoved,
              stuff.dragMovement,
              stuff.dragEventCount,
              capturedPointer,
            )
          } else {
            // Carry the distance forward. Without this each move event is
            // measured alone, so a slow drag (a pixel or two per event) never
            // adds up to the threshold and the drag doesn't start until the
            // pointer moves fast.
            beforeDetected(
              el,
              opts,
              dragOpts,
              mousedownEvent,
              handlers,
              totalDistanceMoved,
              capturedPointer,
            )
          }

          break
      }
    })
  }

  function afterDetected(
    el: ChodrialElement,
    opts: ChordialOpts,
    dragOpts: DragOpts,
    mousedownEvent: MouseEvent,
    handlers: DragHandlers,
    originalTotalDistanceMoved: number,
    originalDragMovement: {x: number; y: number},
    dragEventCount: number,
    capturedPointer: CapturedPointer,
  ) {
    t('afterDetected', el, (e) => {
      switch (e.mouseEvent.type) {
        case 'mouseup':
          handleMouseup(
            opts,
            dragOpts,
            e.mouseEvent,
            handlers,
            true,
            capturedPointer,
          )
          break
        case 'mousemove':
          const isPointerLockUsed = dragOpts.shouldPointerLock && !isSafari

          if (
            didPointerLockCauseMovement(e.mouseEvent, {
              detected: true,
              dragEventCount,
            })
          )
            return

          const totalDistanceMoved =
            originalTotalDistanceMoved +
            Math.abs(e.mouseEvent.movementY) +
            Math.abs(e.mouseEvent.movementX)

          const dragMovement = isPointerLockUsed
            ? {
                // when locked, the pointer event screen position is going to be 0s, since the pointer can't move.
                // So, we use the movement on the event
                x: originalDragMovement.x + e.mouseEvent.movementX,
                y: originalDragMovement.y + e.mouseEvent.movementY,
              }
            : {
                x: e.mouseEvent.screenX - mousedownEvent.screenX,
                y: e.mouseEvent.screenY - mousedownEvent.screenY,
              }

          handlers.onDrag(
            toStudioPx(dragMovement.x),
            toStudioPx(dragMovement.y),
            e.mouseEvent,
            toStudioPx(e.mouseEvent.movementX),
            toStudioPx(e.mouseEvent.movementY),
          )

          afterDetected(
            el,
            opts,
            dragOpts,
            mousedownEvent,
            handlers,
            totalDistanceMoved,
            dragMovement,
            dragEventCount + 1,
            capturedPointer,
          )

          break
      }
    })
  }

  idle()
})()
