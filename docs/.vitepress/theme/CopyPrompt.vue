<script setup lang="ts">
/**
 * A prompt to paste into a coding agent, with a button that copies it. The
 * prompt is a `text` code block inside, so it stays readable as Markdown:
 *
 *   <CopyPrompt label="Copy the setup prompt">
 *
 *   ```text
 *   Set up …
 *   ```
 *
 *   </CopyPrompt>
 */
import {onBeforeUnmount, ref} from 'vue'

defineProps<{label: string}>()

const prompt = ref<HTMLElement>()
const state = ref<'idle' | 'copied' | 'failed'>('idle')
let timer = 0

async function copy() {
  const code = prompt.value!.querySelector('pre code')!
  try {
    await navigator.clipboard.writeText(code.textContent!.trim())
    state.value = 'copied'
  } catch {
    // No clipboard here (an insecure page, or not allowed): select it instead.
    getSelection()!.selectAllChildren(code)
    state.value = 'failed'
  }
  clearTimeout(timer)
  timer = window.setTimeout(() => (state.value = 'idle'), 2500)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="copy-prompt">
    <button type="button" @click="copy">
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <path v-if="state === 'copied'" d="m2.5 7.5 3 3 6-7" />
        <path
          v-else
          d="M5 4.5h6.5V12H5zM9 4.5V2H2.5v7.5H5"
          stroke-linejoin="round"
        />
      </svg>
      <span aria-live="polite">{{
        state === 'copied'
          ? 'Copied'
          : state === 'failed'
            ? 'Selected: copy it with your keyboard'
            : label
      }}</span>
    </button>
    <div ref="prompt" class="copy-prompt-text"><slot /></div>
  </div>
</template>
