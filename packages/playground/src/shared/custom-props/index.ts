import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {addGrade, colour, num, setVars} from '../../kit/props'
import {brandColourEditor} from './editors/brandColour'
import {focalPointEditor} from './editors/focalPoint'
import {fontMenuEditor} from './editors/fontMenu'
import {gradientEditor} from './editors/gradient'
import {css, formats, markup} from './page'
import {
  brandColour,
  campaignFonts,
  cropCss,
  focalPoint,
  fontName,
  gradient,
  gradientCss,
} from './props'
import type {CampaignFont, Picture} from './props'
import state from './state.json'

/**
 * Prop types of this page's own, made with `types.custom()` in `props.ts`: two
 * new kinds of value, and two controls that replace Studio's own for text and
 * colours. The page reads them like any other prop.
 */
studio.initialize(demoStudio('Custom props', httpVersionsProvider))

// Only Studio needs the controls: a real page loads this with it.
studio.extend({
  id: 'campaign',
  propEditors: [
    focalPointEditor,
    gradientEditor,
    fontMenuEditor,
    brandColourEditor,
  ],
})

const shell = mountDemoShell({
  studio,
  title: 'Custom props',
  description:
    'One photo in three formats. Drag the <strong>focus</strong> of <strong>Photo</strong> to move them all, the stops of <strong>Light</strong> to recolour the sun, and pick a font for the <strong>Headline</strong>.',
  breakout: 0,
  css,
})
const {element} = shell.addFrame(1240, 700, {
  portrait: {width: 840, height: 1360},
})
element.innerHTML = markup
const all = (selector: string) =>
  Array.from(element.querySelectorAll<HTMLElement>(selector))

const picture: Picture = {
  src: `${import.meta.env.BASE_URL}art/eclipse.jpg`,
  ratio: 1000 / 1400,
}

const project = getProject('Custom props', {state})
const sheet = project.sheet('Campaign')

const photo = sheet.object('Photo', {
  focus: focalPoint({x: 0.66, y: 0.28}, picture),
  zoom: num(1.25, 1, 4, 'zoom ×'),
})
photo.onValuesChange(({focus, zoom}) => {
  all('.photo').forEach((box, i) => {
    const {width, height, anchor} = formats[i]
    Object.assign(
      box.style,
      cropCss(picture, focus, width / height, zoom, anchor),
    )
  })
})

const light = sheet.object('Light', {
  colours: gradient([
    {color: '#5a4dff', at: 0},
    {color: '#ff4f7b', at: 0.45},
    {color: '#ffb36b', at: 1},
  ]),
  angle: num(20, -180, 360, 'angle °'),
  amount: num(1, 0, 1),
  blend: types.stringLiteral('color', {
    color: 'Color',
    multiply: 'Multiply',
    screen: 'Screen',
    overlay: 'Overlay',
    normal: 'Normal',
  }),
})
light.onValuesChange(({colours, angle, amount, blend}) => {
  for (const wash of all('.wash')) {
    wash.style.backgroundImage = gradientCss(colours, angle)
    wash.style.opacity = String(amount)
    wash.style.mixBlendMode = blend
  }
})

const headline = sheet.object('Headline', {
  text: types.string('Totality'),
  font: fontName('Serif'),
  color: brandColour('Paper'),
  size: num(1, 0.2, 3, 'size ×'),
  weight: types.number(400, {range: [100, 900]}),
  tracking: num(-0.045, -0.2, 1),
  leading: num(0.95, 0.6, 2),
  caps: types.boolean(false),
})
headline.onValuesChange((v) => {
  for (const heading of all('.headline')) {
    heading.textContent = v.text
    setVars(heading, {'--size': v.size})
    Object.assign(heading.style, {
      fontFamily: campaignFonts[v.font as CampaignFont],
      color: v.color.toString(),
      fontWeight: String(v.weight),
      letterSpacing: `${v.tracking}em`,
      lineHeight: String(v.leading),
      textTransform: v.caps ? 'uppercase' : 'none',
    })
  }
})

const line = sheet.object('Line', {
  text: types.string('A night on the roof. 12 August, from sunset.'),
  color: brandColour('Paper'),
  opacity: num(0.75, 0, 1),
})
line.onValuesChange((v) => {
  for (const paragraph of all('.line')) {
    paragraph.textContent = v.text
    paragraph.style.color = v.color.toString()
    paragraph.style.opacity = String(v.opacity)
  }
})

const button = sheet.object('Button', {
  text: types.string('Book a seat'),
  color: brandColour('Paper'),
  ink: brandColour('Night'),
  radius: num(99, 0, 99),
})
button.onValuesChange((v) => {
  for (const pill of all('.button')) {
    pill.textContent = v.text
    pill.style.background = v.color.toString()
    pill.style.color = v.ink.toString()
    pill.style.borderRadius = `${v.radius}px`
  }
})

sheet
  .object('Page / Background', {color: colour('#dcdad5')})
  .onValuesChange((v) => setVars(shell.root, {'--page': v.color}))
addGrade(shell, sheet)

void addPlayback(shell, sheet, {loop: true, still: 0})
