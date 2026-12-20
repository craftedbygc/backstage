/** Doc model for `@unseenco/backstage/dev-server/vite`. */
import path from 'path'
import {buildDocModel} from '../../../devEnv/apiDocModel'

const projectFolder = path.join(__dirname, '..')
buildDocModel({
  configFile: path.join(__dirname, 'api-extractor.json'),
  entry: path.join(projectFolder, 'dist/vite.d.ts'),
  packageJsonFile: path.join(projectFolder, 'package.json'),
  name: '@unseenco/backstage-dev-server-vite',
})
