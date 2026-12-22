import * as path from 'path'
// The compiler is build tooling, outside any path alias.
// eslint-disable-next-line local/no-relative-imports
import {compileCssModule, cssModuleId} from '../../../devEnv/cssModules'

const notifyCss = path.join(__dirname, '../notify.module.css')

/** Runs compiled module code with a stub registry; returns its exports and sheet. */
function evaluate(code: string) {
  const registered: Array<[string, string]> = []
  const body = code
    .replace(/^import \{registerStudioStyles\} from .*$/m, '')
    .replace(/export\s*\{\s*(\w+) as default\s*\};?/, 'const __default = $1;')
  const classes = new Function(
    'registerStudioStyles',
    `${body}\nreturn __default`,
  )((id: string, css: string) => registered.push([id, css]))
  return {classes: classes as Record<string, string>, registered}
}

describe('studio CSS modules', () => {
  test('ids are the file name plus a path hash', () => {
    expect(cssModuleId(notifyCss)).toMatch(/^notify_[0-9a-f]{6}$/)
    expect(cssModuleId('/a/Button.module.css')).not.toBe(
      cssModuleId('/b/Button.module.css'),
    )
  })

  test('a module exports its class map and registers matching CSS', async () => {
    const id = cssModuleId(notifyCss)
    const {classes, registered} = evaluate(await compileCssModule(notifyCss))

    expect(classes.panel).toBe(`${id}_panel`)
    expect(classes.item).toBe(`${id}_item`)
    expect(registered).toHaveLength(1)
    const [registeredId, css] = registered[0]
    expect(registeredId).toBe(id)
    expect(css).toContain(`.${id}_item[data-type=error] .${id}_icon`)
    // :global() selectors stay unprefixed
    expect(css).toContain(`#pointer-root .${id}_panel`)
  })

  test('minified output keeps local names unique to the module', async () => {
    const id = cssModuleId(notifyCss)
    const {classes, registered} = evaluate(
      await compileCssModule(notifyCss, {minify: true}),
    )
    expect(classes.panel).toBe(`${id}_panel`)
    expect(registered[0][1]).not.toMatch(/\n/)
  })
})
