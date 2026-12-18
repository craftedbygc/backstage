import {defineConfig} from 'vite'
import {backstageDevServer} from '@unseenco/backstage/dev-server/vite'

export default defineConfig({
  plugins: [backstageDevServer()],
  build: {
    target: 'es2020',
  },
})
