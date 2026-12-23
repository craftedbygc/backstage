import {readFileSync} from 'fs'
import path from 'path'
import {
  publicPrimitiveClasses,
  publicStudioTokens,
  toPublicCss,
} from './paneClasses'
import {deriveStudioTokens} from './tokens'

const docs = readFileSync(
  path.join(__dirname, '../../../../docs/guide/manual/authoring-extensions.md'),
  'utf8',
)

describe('public pane styles', () => {
  // If one of these fails, an extension somewhere just lost its styling.
  it.each(publicStudioTokens)(
    '--studio-%s exists and is documented',
    (name) => {
      expect(deriveStudioTokens()).toHaveProperty(`--studio-${name}`)
      expect(docs).toContain(`--studio-${name}\``)
    },
  )

  it.each(Object.entries(publicPrimitiveClasses))(
    '%s still has the classes the public ones are made from',
    (module, names) => {
      const css = readFileSync(
        path.join(__dirname, `../primitives/${module}/${module}.module.css`),
        'utf8',
      )
      for (const local of Object.keys(names)) {
        expect(css).toMatch(new RegExp(`\\.${local}(?![\\w-])`))
      }
    },
  )

  it('swaps every class, and only whole names', () => {
    const css = toPublicCss(
      '.B_1_button{a:b}.B_1_buttonIcon{c:d}.B_1_button.B_1_button:hover{e:f}',
      {button: 'B_1_button', buttonIcon: 'B_1_buttonIcon'},
      {button: 'bs-button'},
    )
    expect(css).toBe(
      '.bs-button{a:b}.bs-button-buttonIcon{c:d}.bs-button.bs-button:hover{e:f}',
    )
  })

  it('takes ARIA states as well as the primitives’ data attributes', () => {
    const classMap = {button: 'B_1_button'}
    const names = {button: 'bs-button'}
    expect(
      toPublicCss('.B_1_button[data-selected]{a:b}', classMap, names),
    ).toBe(
      '.bs-button:is([data-selected],[aria-pressed=true],[aria-selected=true]){a:b}',
    )
    expect(
      toPublicCss('.B_1_button[aria-disabled="true"]{a:b}', classMap, names),
    ).toBe('.bs-button:is([aria-disabled="true"],:disabled){a:b}')
  })
})
