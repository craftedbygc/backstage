import type {Theme} from 'vitepress'
import DefaultTheme from 'vitepress/theme-without-fonts'
import 'virtual:studio-tokens.css'
import './style.css'
import CopyPrompt from './CopyPrompt.vue'
import Demo from './Demo.vue'
import DemoLink from './DemoLink.vue'
import Home from './Home.vue'
import Layout from './Layout.vue'
import Shot from './Shot.vue'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({app}) {
    app.component('CopyPrompt', CopyPrompt)
    app.component('Demo', Demo)
    app.component('DemoLink', DemoLink)
    app.component('Home', Home)
    app.component('Shot', Shot)
  },
} satisfies Theme
