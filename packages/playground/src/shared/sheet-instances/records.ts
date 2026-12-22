export type Record = {
  /** The instance id of the record's sheet. The first record has the default one. */
  id: string
  title: string
  artist: string
  price: number
  /** CSS background of the sleeve. */
  sleeve: string
  /** The paper label in the middle of the disc. */
  label: string
  /** Large type on the sleeves that have no picture. */
  type?: {text: string; color: string; size: number}
}

const art = (name: string) =>
  `center / cover url(${import.meta.env.BASE_URL}art/${name}.jpg)`

export const records: Record[] = [
  {
    id: 'Totality',
    title: 'Totality',
    artist: 'Ines Varga',
    price: 24,
    sleeve: art('eclipse'),
    label: '#ff8a3c',
  },
  {
    id: 'Forty-five',
    title: 'Forty-five',
    artist: 'The Lower Deck',
    price: 12,
    sleeve: '#1b35ff',
    label: '#ff9ecb',
    type: {text: '45', color: '#ff9ecb', size: 160},
  },
  {
    id: 'Slow chrome',
    title: 'Slow Chrome',
    artist: 'Ada Field',
    price: 26,
    sleeve: art('bloom'),
    label: '#d9d5e6',
  },
  {
    id: 'Moire',
    title: 'Moiré',
    artist: 'Two Rooms',
    price: 22,
    sleeve:
      'repeating-radial-gradient(circle at 38% 42%, #0b0b0c 0 4px, #f4f1ea 4.6px 8px), #fff',
    label: '#f4f1ea',
  },
  {
    id: 'Fluorescent',
    title: 'Fluorescent',
    artist: 'Night Office',
    price: 24,
    sleeve: art('fluted'),
    label: '#7a5cff',
  },
  {
    id: 'Above 900 m',
    title: 'Above 900 m',
    artist: 'Treeline',
    price: 21,
    sleeve: art('contour'),
    label: '#6aa84a',
  },
  {
    id: 'Loud',
    title: 'Quiet, Loud',
    artist: 'Mono Mono',
    price: 19,
    sleeve: '#f1ede4',
    label: '#e5251c',
    type: {text: 'LOUD', color: '#e5251c', size: 66},
  },
  {
    id: 'Soft planet',
    title: 'Soft Planet',
    artist: 'Juno Park',
    price: 25,
    sleeve: art('orb'),
    label: '#ff5a4a',
  },
]
