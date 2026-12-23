/** Doc models for `@unseenco/backstage/threejs/extension` and `/r3f`. */
import path from 'path'
import {buildDocModel} from '../../../devEnv/apiDocModel'

const projectFolder = path.join(__dirname, '..')
for (const entry of ['extension', 'r3f']) {
  buildDocModel({
    configFile: path.join(__dirname, 'api-extractor.json'),
    entry: path.join(projectFolder, `dist/${entry}.d.ts`),
    packageJsonFile: path.join(projectFolder, 'package.json'),
    name: `@unseenco/backstage-threejs-${entry}`,
  })
}
