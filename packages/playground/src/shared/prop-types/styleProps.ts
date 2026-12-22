import {types} from '@unseenco/backstage'
import {colour, num, textProps} from '../../kit/props'

/**
 * `Cards / Style`: what every card has in common, for restyling the whole set
 * at once. Each card keeps its own words, finish, colours and place.
 */
export const styleProps = () => {
  const title = textProps({text: '', color: '#000', weight: 600, leading: 0.92})
  const caption = textProps({
    text: '',
    color: '#000',
    weight: 500,
    tracking: 0,
    leading: 14 / 11,
  })
  return {
    title: types.compound({
      font: title.font,
      weight: title.weight,
      leading: title.leading,
      caps: title.caps,
      align: types.stringLiteral('left', {
        left: 'Left',
        center: 'Centre',
        right: 'Right',
      }),
    }),
    captions: types.compound({
      kicker: types.string('Phenomena'),
      footer: types.string('Lithograph on foil'),
      size: caption.size,
      font: caption.font,
      weight: caption.weight,
      tracking: caption.tracking,
      caps: caption.caps,
    }),
    shape: types.compound({
      width: num(280, 120, 520),
      height: num(392, 160, 640),
      radius: num(15, 0, 140),
      border: num(0, 0, 24, 'border px'),
      borderColor: colour('#ffffff'),
      padding: num(1, 0, 3, 'padding ×'),
    }),
    foil: types.compound({
      angle: num(114, -180, 360, 'angle °'),
      scale: num(1, 0.3, 4, 'pattern size ×'),
      hue: num(0, -180, 180, 'hue shift'),
      lines: num(1, 0, 2, 'scan lines'),
      glare: num(1, 0, 2),
    }),
    back: types.compound({
      letter: types.string('P'),
      color: colour('#0c0c0f'),
      rings: colour('#ffffff', 0.13),
      ringGap: num(9, 3, 40, 'ring gap px'),
      badge: colour('#f1efe9'),
      badgeInk: colour('#0c0c0f', 1, 'badge ink'),
      badgeSize: num(74, 0, 220, 'badge px'),
    }),
    soldColor: colour('#ff3b1f'),
    shadow: num(1, 0, 2),
    lean: num(1, 0, 3, 'pointer lean ×'),
    spacing: num(1, 0, 2.5, 'spacing ×'),
  }
}
