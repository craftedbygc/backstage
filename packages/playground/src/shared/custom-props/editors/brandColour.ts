import {definePropEditor} from '@unseenco/backstage/studio'
import {hexToRgba} from '../../../kit/props'
import {isSameColour} from '../props'
import {addStyle} from './drag'

const css = `
.swatch { width: 20px; height: 20px; padding: 0; border: 0; border-radius: 50%; background: var(--colour); box-shadow: inset 0 0 0 1px var(--studio-line-strong); cursor: pointer; }
.swatch[aria-pressed='true'] { box-shadow: 0 0 0 2px var(--studio-panel), 0 0 0 3.5px var(--studio-accent); }
.swatch:focus-visible { outline: 1.5px solid var(--studio-accent-line); outline-offset: 4px; }
`

type Colour = ReturnType<typeof hexToRgba>

/** The brand's colours, and no way to pick another. */
export const brandColourEditor = definePropEditor<
  Colour,
  {colours: Record<string, string>}
>({
  type: 'demo/brand-colour',
  mount({node, prop, options, signal}) {
    addStyle(node, css)
    const swatches = Object.entries(options.colours ?? {}).map(
      ([name, hex]) => {
        const colour = hexToRgba(hex)
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'swatch'
        button.title = button.ariaLabel = name
        button.style.setProperty('--colour', hex)
        button.onclick = () => prop.set(colour)
        node.append(button)
        return {button, colour}
      },
    )
    prop.onChange(
      ({value, mixed}) => {
        for (const {button, colour} of swatches) {
          button.setAttribute(
            'aria-pressed',
            String(!mixed && isSameColour(value, colour)),
          )
        }
      },
      {signal},
    )
  },
})
