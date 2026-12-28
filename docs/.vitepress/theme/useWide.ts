import {onBeforeUnmount, onMounted} from 'vue'
import type {Ref} from 'vue'

/**
 * For a figure that is wider than the text: it runs over the column of "On this
 * page", so that fades out for as long as the figure is beside it.
 */
export function useWide(figure: Ref<HTMLElement | null | undefined>) {
  let stop = () => {}
  onMounted(() => {
    const aside = document.querySelector<HTMLElement>('.VPDocAsideOutline')
    if (!aside) return
    let queued = 0
    const check = () => {
      queued = 0
      if (!figure.value) return
      const a = aside.getBoundingClientRect()
      const f = figure.value.getBoundingClientRect()
      const covers =
        a.width > 0 &&
        f.right > a.left &&
        f.top < a.bottom + 16 &&
        f.bottom > a.top - 16
      covering[covers ? 'add' : 'delete'](figure.value)
      aside.toggleAttribute('data-covered', covering.size > 0)
    }
    const queue = () => {
      queued ||= requestAnimationFrame(check)
    }
    const el = figure.value
    addEventListener('scroll', queue, {passive: true})
    addEventListener('resize', queue)
    queue()
    stop = () => {
      cancelAnimationFrame(queued)
      removeEventListener('scroll', queue)
      removeEventListener('resize', queue)
      if (el) covering.delete(el)
      aside.toggleAttribute('data-covered', covering.size > 0)
    }
  })
  onBeforeUnmount(() => stop())
}

const covering = new Set<HTMLElement>()
