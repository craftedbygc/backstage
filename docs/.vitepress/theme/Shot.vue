<script setup lang="ts">
/**
 * A picture of Studio from `docs/shots/`, taken by `yarn docs:screenshots`.
 *
 *   <Shot name="graph-editor" alt="The graph editor with one curve selected" />
 *
 * The pictures are cut out: only Studio's panes, on nothing, so the backdrop and
 * the shadow are the page's. Never larger than in Studio, so its text stays the
 * size of Studio's. A picture wider than the text takes the room it needs.
 */
import {computed, ref} from 'vue'
import {data as sizes} from './shots.data'
import {useWide} from './useWide'

const props = defineProps<{name: string; alt: string; caption?: string}>()

const files = import.meta.glob<string>('../../shots/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})
const src = computed(() => files[`../../shots/${props.name}.webp`])
const size = computed(() => sizes[props.name])

const figure = ref<HTMLElement>()
useWide(figure)
</script>

<template>
  <figure
    v-if="src && size"
    ref="figure"
    class="shot wide"
    :style="{'--natural': `${size.width}px`}"
  >
    <div class="shot-tray">
      <img
        :src="src"
        :alt="alt"
        :width="size.width"
        :height="size.height"
        loading="lazy"
      />
    </div>
    <figcaption v-if="caption">{{ caption }}</figcaption>
  </figure>
</template>
