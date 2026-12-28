<script setup lang="ts">
/**
 * A playground demo running in a page, with the real Studio in it.
 *
 *   <Demo name="sequencing" panes="sequencer" />
 *
 * It starts when it scrolls into view and stops when it has scrolled away,
 * unless someone has clicked in it: then it keeps what they did. On phones, and
 * for people who ask for less motion, its picture has a button instead.
 *
 * Title, description and picture come from the demo itself. `panes` lists the
 * parts of Studio to show: `outline`, `details`, `sequencer`. `select` starts
 * with an object selected: `select="Sheet::Object"`.
 */
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import {findDemo, playgroundUrl, previewOf} from './demos'
import {useWide} from './useWide'

const props = defineProps<{
  name: string
  panes?: string
  select?: string
}>()

const demo = computed(() => findDemo(props.name))
const preview = computed(() => previewOf(props.name))
const url = computed(() => `${playgroundUrl}shared/${props.name}/`)
const embedUrl = computed(
  () =>
    `${url.value}?embed=${props.panes ?? ''}` +
    (props.select ? `&select=${encodeURIComponent(props.select)}` : ''),
)

const figure = ref<HTMLElement>()
const screen = ref<HTMLElement>()
const frame = ref<HTMLIFrameElement>()
const running = ref(false)
const loaded = ref(false)
/** Off while the page scrolls, so a wheel turned over a demo scrolls the page. */
const interactive = ref(false)
const byHand = ref(true)
let used = false

useWide(figure)

function start() {
  running.value = true
}
function stop() {
  running.value = loaded.value = interactive.value = used = false
}
function onScroll() {
  interactive.value = false
}
/** A click in the demo moves the focus into its frame. */
function onBlur() {
  if (frame.value && document.activeElement === frame.value) used = true
}

let observer: IntersectionObserver | undefined
onMounted(() => {
  byHand.value = matchMedia(
    '(max-width: 767px), (prefers-reduced-motion: reduce)',
  ).matches
  addEventListener('blur', onBlur)
  addEventListener('scroll', onScroll, {passive: true})
  if (byHand.value) return
  observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.intersectionRatio >= 0.25) start()
      else if (!entry.isIntersecting && !used) stop()
    },
    {threshold: [0, 0.25]},
  )
  observer.observe(screen.value!)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  removeEventListener('blur', onBlur)
  removeEventListener('scroll', onScroll)
})
</script>

<template>
  <figure ref="figure" class="demo wide">
    <div
      ref="screen"
      class="demo-screen"
      :data-loaded="loaded || undefined"
      @pointermove="interactive = running"
    >
      <img v-if="preview" :src="preview" alt="" width="880" height="440" />
      <iframe
        v-if="running"
        ref="frame"
        :src="embedUrl"
        :title="demo.title"
        :style="{pointerEvents: interactive || byHand ? 'auto' : 'none'}"
        @load="loaded = true"
      />
      <button
        v-else-if="byHand"
        type="button"
        class="demo-start"
        @click="start"
      >
        <span>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 1.2v9.6L10.5 6z" fill="currentColor" />
          </svg>
          Try it here
        </span>
      </button>
    </div>
    <figcaption>
      <span
        ><strong>{{ demo.title }}</strong> {{ demo.description }}</span
      >
      <a :href="url" target="_blank" rel="noreferrer"
        >Open full demo <span aria-hidden="true">↗</span></a
      >
    </figcaption>
  </figure>
</template>
