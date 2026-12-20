/**
 * Builds the api-extractor doc model for the `@unseenco/backstage/threejs/extension`
 * entry point. It shares the package (and its package.json) with the runtime
 * entry, so the model gets its own package name to keep api-documenter's pages
 * apart: `.temp/api/backstage-threejs-extension.api.json`.
 */
import {Extractor, ExtractorConfig} from '@microsoft/api-extractor'
import fs from 'fs'
import path from 'path'

const projectFolder = path.join(__dirname, '..')
const monorepoRoot = path.join(projectFolder, '../..')
const configObjectFullPath = path.join(__dirname, 'api-extractor.json')
const packageJsonFullPath = path.join(projectFolder, 'package.json')

const configObject = ExtractorConfig.loadFile(configObjectFullPath)
configObject.mainEntryPointFilePath = path.join(
  projectFolder,
  'dist/extension.d.ts',
)
configObject.docModel = {
  ...configObject.docModel,
  enabled: true,
  apiJsonFilePath: path.join(
    monorepoRoot,
    '.temp/api/backstage-threejs-extension.api.json',
  ),
}

const extractorConfig = ExtractorConfig.prepare({
  configObject,
  configObjectFullPath,
  packageJsonFullPath,
  packageJson: {
    ...JSON.parse(fs.readFileSync(packageJsonFullPath, 'utf8')),
    name: '@unseenco/backstage-threejs-extension',
  },
})

const result = Extractor.invoke(extractorConfig, {localBuild: true})
if (!result.succeeded) {
  console.error(
    `api-extractor (threejs/extension) failed with ${result.errorCount} error(s)`,
  )
  process.exit(1)
}
