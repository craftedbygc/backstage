<script setup lang="ts">
import {withBase} from 'vitepress'
import Demo from './Demo.vue'
import {demos, findDemo, playgroundUrl, previewOf} from './demos'

const paths = [
  {
    title: 'I write code',
    text: 'Declare what can move, and ship a small runtime with a JSON file.',
    links: [
      ['Quick start', '/guide/start/quick-start'],
      ['How it fits together', '/guide/start/how-it-fits-together'],
      ['Three.js', '/guide/start/three-js'],
      ['React Three Fiber', '/guide/start/react-three-fiber'],
      ['GSAP', '/guide/integrations/gsap'],
      ['API reference', '/api/'],
    ],
  },
  {
    title: 'I design and edit',
    text: 'Set values, keyframes and easing on the real page. No code.',
    links: [
      ['A tour of Studio', '/guide/studio/'],
      ['Sequencer', '/guide/studio/sequencer'],
      ['Easing', '/guide/studio/easing'],
      ['Phones and tablets', '/guide/studio/page-sizes'],
      ['Keyboard and mouse', '/guide/studio/shortcuts'],
    ],
  },
  {
    title: 'I work with an agent',
    text: 'Ask for a change and get a preview to apply or discard.',
    links: [
      ['Start with an agent', '/guide/start/with-an-agent'],
      ['Which route is yours', '/guide/agents/'],
      ['Edit on your machine', '/guide/agents/edit-on-your-machine'],
      ['What an agent can do', '/guide/agents/what-agents-can-do'],
    ],
  },
]

const shown = [
  'product-hero',
  'shader-hero',
  'camera-paths',
  'gsap-tweens',
  'feature-grid',
  'particle-morph',
].map((name) => ({...findDemo(name), preview: previewOf(name)}))
</script>

<template>
  <div class="home">
    <header class="home-head">
      <h1>Animate your page<br />on the page itself</h1>
      <div>
        <p>
          Backstage is a motion library with a visual editor. Say in code what
          can move, then set the timing in Studio, on top of your real page.
        </p>
        <p class="home-actions">
          <a class="home-primary" :href="withBase('/guide/start/quick-start')"
            >Quick start</a
          >
          <a :href="withBase('/guide/studio/')">Tour of Studio</a>
        </p>
      </div>
    </header>

    <Demo name="sequencing" panes="sequencer" />

    <section class="home-paths" aria-label="Where to start">
      <div v-for="path in paths" :key="path.title">
        <h2>{{ path.title }}</h2>
        <p>{{ path.text }}</p>
        <ul>
          <li v-for="[text, link] in path.links" :key="link">
            <a :href="withBase(link)">{{ text }}</a>
          </li>
        </ul>
      </div>
    </section>

    <section class="home-demos">
      <h2>
        Demos
        <a :href="playgroundUrl" target="_blank" rel="noreferrer"
          >See all {{ demos.length }}</a
        >
      </h2>
      <ul>
        <li v-for="demo in shown" :key="demo.name">
          <a
            :href="`${playgroundUrl}shared/${demo.name}/`"
            target="_blank"
            rel="noreferrer"
          >
            <img
              :src="demo.preview"
              alt=""
              width="880"
              height="440"
              loading="lazy"
            />
            {{ demo.title }}
          </a>
        </li>
      </ul>
    </section>
  </div>
</template>
