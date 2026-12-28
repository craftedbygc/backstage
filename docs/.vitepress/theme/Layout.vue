<script setup lang="ts">
/** VitePress' layout with the playground's header: name and version, links. */
import DefaultTheme from 'vitepress/theme-without-fonts'
import {version} from '../../../package.json'
import {playgroundUrl} from './demos'

const outside = [
  {text: 'Demos', link: playgroundUrl},
  {text: 'GitHub', link: 'https://github.com/craftedbygc/backstage'},
]
</script>

<template>
  <DefaultTheme.Layout>
    <template #nav-bar-title-after>
      <span class="nav-version">{{ version }}</span>
    </template>
    <template #nav-bar-content-after>
      <nav class="nav-outside" aria-label="Other sites">
        <a
          v-for="{text, link} in outside"
          :key="link"
          :href="link"
          target="_blank"
          rel="noreferrer"
          >{{ text }} <span aria-hidden="true">↗</span></a
        >
      </nav>
    </template>
    <template #nav-screen-content-after>
      <nav class="nav-screen-outside" aria-label="Other sites">
        <a
          v-for="{text, link} in outside"
          :key="link"
          :href="link"
          target="_blank"
          rel="noreferrer"
          >{{ text }} <span aria-hidden="true">↗</span></a
        >
      </nav>
    </template>
  </DefaultTheme.Layout>
</template>
