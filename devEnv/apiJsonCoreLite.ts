/**
 * Doc model for `@unseenco/backstage/core-lite`. Lives here rather than in
 * `backstage/` so it can share `apiDocModel.ts`; run by the backstage
 * workspace's `build:api-json:core-lite`.
 */
import path from 'path'
import {buildDocModel} from './apiDocModel'

const backstageFolder = path.join(__dirname, '../backstage')
buildDocModel({
  configFile: path.join(backstageFolder, 'core/devEnv/api-extractor.json'),
  entry: path.join(
    backstageFolder,
    '.temp/declarations/core/src/index-lite.d.ts',
  ),
  packageJsonFile: path.join(backstageFolder, 'core/package.json'),
  name: '@unseenco/backstage-core-lite',
})
