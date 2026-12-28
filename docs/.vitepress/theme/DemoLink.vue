<script setup lang="ts">
/**
 * A card that opens a playground demo in a new tab, for pages where running it
 * in the page isn't worth it. The text says what to look for in the demo.
 *
 *   <DemoLink name="gsap-page-mode">Scroll to take the lens apart.</DemoLink>
 *
 * Without text it shows the demo's own description. `query` is added to the
 * address: `query="scroll=lenis"`.
 */
import {computed} from 'vue'
import {findDemo, playgroundUrl, previewOf} from './demos'

const props = defineProps<{name: string; query?: string}>()
const demo = computed(() => findDemo(props.name))
</script>

<template>
  <a
    class="demo-link"
    :href="`${playgroundUrl}shared/${name}/${query ? `?${query}` : ''}`"
    target="_blank"
    rel="noreferrer"
  >
    <img
      :src="previewOf(name)"
      alt=""
      width="880"
      height="440"
      loading="lazy"
    />
    <span class="demo-link-text">
      <strong>{{ demo.title }}</strong>
      <span
        ><slot>{{ demo.description }}</slot></span
      >
    </span>
    <span class="demo-link-open"
      >Open demo <span aria-hidden="true">↗</span></span
    >
  </a>
</template>
