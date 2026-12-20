/**
 * Builds an api-extractor doc model for a secondary entry point that shares
 * its package (and package.json) with another entry, e.g.
 * `@unseenco/backstage/threejs/extension` or `@unseenco/backstage/core-lite`.
 * The model gets its own package name, so api-documenter writes its pages
 * apart: `.temp/api/<unscoped name>.api.json`.
 */
import {Extractor, ExtractorConfig} from '@microsoft/api-extractor'
import fs from 'fs'
import path from 'path'

const monorepoRoot = path.join(__dirname, '..')

export function buildDocModel(opts: {
  /** The package's api-extractor.json. */
  configFile: string
  /** The entry's declaration file. */
  entry: string
  packageJsonFile: string
  /** Workspace-style name, e.g. `@unseenco/backstage-core-lite`. */
  name: string
}) {
  const configObject = ExtractorConfig.loadFile(opts.configFile)
  configObject.mainEntryPointFilePath = opts.entry
  configObject.docModel = {
    ...configObject.docModel,
    enabled: true,
    apiJsonFilePath: path.join(
      monorepoRoot,
      `.temp/api/${opts.name.replace(/^@[^/]+\//, '')}.api.json`,
    ),
  }
  // tsdoc-metadata.json belongs to the package's main entry.
  configObject.tsdocMetadata = {enabled: false}

  const extractorConfig = ExtractorConfig.prepare({
    configObject,
    configObjectFullPath: opts.configFile,
    packageJsonFullPath: opts.packageJsonFile,
    packageJson: {
      ...JSON.parse(fs.readFileSync(opts.packageJsonFile, 'utf8')),
      name: opts.name,
    },
  })

  const result = Extractor.invoke(extractorConfig, {localBuild: true})
  if (!result.succeeded) {
    throw new Error(
      `api-extractor (${opts.name}) failed with ${result.errorCount} error(s)`,
    )
  }
}
