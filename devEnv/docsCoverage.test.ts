/**
 * Every public export is mentioned in the guide, or listed here with the reason
 * it isn't. The API reference has all of them; this finds the ones nobody has
 * explained.
 */
import fs from 'fs'
import path from 'path'
import fg from 'fast-glob'
import ts from 'typescript'

const root = path.join(__dirname, '..')
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8')
const parse = (file: string) =>
  ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true)

/** The values (not types) a module exports by name. */
function exportedValues(file: string): string[] {
  const names: string[] = []
  for (const node of parse(file).statements) {
    if (ts.isExportDeclaration(node)) {
      if (node.isTypeOnly || !node.exportClause) continue
      if (!ts.isNamedExports(node.exportClause)) continue
      for (const item of node.exportClause.elements) {
        if (!item.isTypeOnly) names.push(item.name.text)
      }
      continue
    }
    const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : []
    if (!modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
      continue
    if (ts.isFunctionDeclaration(node) && node.name) names.push(node.name.text)
    if (ts.isVariableStatement(node)) {
      for (const {name} of node.declarationList.declarations) {
        if (ts.isIdentifier(name)) names.push(name.text)
      }
    }
  }
  return names
}

/** The members of an interface or an object type. */
function members(file: string, name: string): string[] {
  const names: string[] = []
  const collect = (nodes: ts.NodeArray<ts.TypeElement>) => {
    for (const member of nodes) {
      if (member.name && ts.isIdentifier(member.name)) {
        names.push(member.name.text)
      }
    }
  }
  const visit = (type: ts.Node) => {
    if (ts.isTypeLiteralNode(type)) collect(type.members)
    else ts.forEachChild(type, visit)
  }
  for (const node of parse(file).statements) {
    if (ts.isInterfaceDeclaration(node) && node.name.text === name) {
      collect(node.members)
    }
    if (ts.isTypeAliasDeclaration(node) && node.name.text === name) {
      visit(node.type)
    }
  }
  expect({name, found: names.length > 0}).toEqual({name, found: true})
  return names
}

const core = 'backstage/core/src'
const studio = 'backstage/studio/src/BackstageStudio.ts'

const surfaces: Record<string, () => string[]> = {
  core: () => exportedValues(`${core}/coreExportsShared.ts`),
  'project.*': () =>
    members(`${core}/projects/BackstageProject.ts`, 'IProject'),
  'getProject() options': () =>
    members(`${core}/projects/BackstageProject.ts`, 'IProjectConfig'),
  'sheet.*': () => members(`${core}/sheets/BackstageSheet.ts`, 'ISheet'),
  'object.*': () =>
    members(`${core}/sheetObjects/BackstageSheetObject.ts`, 'ISheetObject'),
  'sequence.*': () =>
    members(`${core}/sequences/BackstageSequence.ts`, 'ISequence'),
  Studio: () => exportedValues('backstage/studio/src/index.ts'),
  'studio.*': () => members(studio, 'IStudio'),
  'studio.initialize() options': () => members(studio, '_StudioInitializeOpts'),
  'studio.ui.*': () => members(studio, 'IStudioUI'),
  'studio.panes.*': () => members(studio, 'IStudioPanes'),
  'studio.transaction()': () => members(studio, 'ITransactionAPI'),
  'pane definitions': () => members(studio, 'PaneClassDefinition'),
  threejs: () => exportedValues('packages/threejs/src/index.ts'),
  'threejs/extension': () =>
    exportedValues('packages/threejs/src/extension.ts'),
  'threejs/r3f': () => exportedValues('packages/threejs/src/r3f.ts'),
  gsap: () => exportedValues('packages/gsap/src/index.ts'),
  animejs: () => exportedValues('packages/animejs/src/index.ts'),
  controls: () => exportedValues(`${core}/controls.ts`),
  'controls().*': () => members(`${core}/controls.ts`, 'Controls'),
  'controls/elements': () =>
    exportedValues(`${core}/controlsElements/index.ts`),
  'themes for controls': () => [
    ...members(`${core}/controlsElements/theme.ts`, 'ControlsTheme'),
    ...members(`${core}/controlsElements/theme.ts`, 'ControlsThemeColors'),
  ],
  lenis: () => exportedValues(`${core}/lenis.ts`),
  'studio-requested': () => exportedValues(`${core}/studio-requested.ts`),
  react: () => exportedValues('packages/react/src/index.ts'),
  'dev-server': () => exportedValues('packages/dev-server/src/index.ts'),
  'dev-server/vite': () => exportedValues('packages/dev-server/src/vite.ts'),
}

/** Left out of the guide on purpose, by reason. */
const notInGuide: Record<string, string[]> = {
  'Used by our own packages': [
    'privateAPI',
    'setPrivateAPI',
    'getBackstageCoreRafDriver',
    'peekBackstageCoreRafDriver',
    'getStudio',
    'setStudio',
    'pathTools',
    'mergeExcludeInput',
    'parseUniformGui',
    'EXTENSION_ID',
    'registerAnimationInRegistry',
    'scheduleGsapTickerRafWarningCheck',
    'warnIfGsapTickerNotDrivingBackstageRaf',
    'isRafDriverDrivenByGsapTicker',
    'getBackstagePageScrollContext',
    'DEV_SERVER_API_VERSION',
    'DEV_SERVER_BASE_PATH',
    'DEV_SERVER_DEFAULT_PORT',
    'SUPPORTED_DEFINITION_VERSIONS',
    'DEFAULT_MAX_BODY_BYTES',
    'DEFAULT_BACKUP_COUNT',
  ],
  'Replaced by another member (deprecated)': [],
}

const guide = fg.sync('docs/guide/**/*.md', {cwd: root}).map(read).join('\n')
const mentioned = new Set(guide.match(/[A-Za-z_$][\w$]*/g))
const excused = new Set(Object.values(notInGuide).flat())

test.each(Object.keys(surfaces))('the guide covers %s', (surface) => {
  const missing = surfaces[surface]().filter(
    (name) => !mentioned.has(name) && !excused.has(name),
  )
  expect(missing).toEqual([])
})
