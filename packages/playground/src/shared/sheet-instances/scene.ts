import type {Record} from './records'

export const FRAME = {width: 1180, height: 580}
export const PORTRAIT = {width: 600, height: 1160}

export const recordMarkup = ({title, artist, price, type}: Record) => `
<button class="record" aria-label="${title} by ${artist}">
  <span class="disc"><i></i><b></b></span>
  <span class="sleeve">${
    type
      ? `<span class="type" style="--type-color: ${type.color}; --type-size: ${type.size}px">${type.text}</span>`
      : ''
  }</span>
  <span class="text"><strong>${title}</strong><span class="artist">${artist}</span><span class="price">£${price}</span></span>
</button>
`

export const css = `
.pg-shell { background: var(--page-bg, #ffc91f) linear-gradient(var(--page-angle, 180deg), transparent, var(--page-bg2, transparent)); }
.pg-frame {
  box-sizing: border-box;
  padding-top: var(--top, 0px);
  display: grid;
  grid-template-columns: repeat(var(--columns, 4), 1fr);
  grid-auto-rows: 1fr;
  gap: var(--gap, 0px);
}
.pg-frame .record { --zoom: var(--fit, 1); }
.pg-frame[data-portrait] .record { --zoom: var(--fit-portrait, 1); }
.pg-frame[data-portrait] { grid-template-columns: repeat(var(--columns-portrait, 2), 1fr); }
.heading, .subheading { position: absolute; left: 0; top: 0; margin: 0; pointer-events: none; white-space: nowrap; }
.heading { font-size: calc(48px * var(--size, 1)); }
.subheading { font-size: calc(20px * var(--size, 1)); }
.record {
  position: relative;
  padding: 0;
  border: 0;
  background: none;
  color: #14110a;
  text-align: left;
  cursor: pointer;
}
.record:focus-visible { outline: 3px solid #14110a; outline-offset: -4px; border-radius: 14px; }
.record > * { zoom: var(--zoom); position: absolute; left: 24px; top: 24px; width: calc(var(--sleeve-size, 184) * 1px); height: calc(var(--sleeve-size, 184) * 1px); }
.sleeve {
  overflow: hidden;
  border-radius: calc(var(--sleeve-radius, 3) * 1px);
  background: var(--sleeve);
  transform: translateY(calc(var(--lift) * -1px)) perspective(calc(var(--sleeve-perspective, 700) * 1px)) rotateY(calc(var(--open) * -1deg)) rotate(calc(var(--tilt) * 1deg));
  transform-origin: 0 50%;
  box-shadow:
    0 calc(2px + var(--lift) * 1.6px) calc(5px + var(--lift) * 2.4px) rgb(var(--sleeve-shadowColor, 70 40 0) / calc((0.4 - var(--lift) * 0.006) * var(--sleeve-shadow, 1))),
    inset 0 0 0 1px var(--sleeve-rim, rgba(255, 255, 255, 0.14));
}
/* A printed pattern and a wash of colour over the card, under the type. */
.sleeve::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(var(--sleeve-tint, transparent), var(--sleeve-tint, transparent)), var(--sleeve-pattern-image, none);
}
/* Card stock: a worn edge where the disc goes in, and a soft sheen. */
.sleeve::after {
  content: '';
  position: absolute;
  inset: 0;
  opacity: var(--sleeve-sheen, 1);
  background:
    linear-gradient(90deg, transparent 95%, rgba(0, 0, 0, 0.22) 98.5%, rgba(255, 255, 255, 0.4) 99%),
    linear-gradient(115deg, rgba(255, 255, 255, 0.2), transparent 32%, transparent 76%, rgba(0, 0, 0, 0.14));
}
.type {
  position: absolute;
  left: 8px;
  bottom: 0.06em;
  color: var(--type-ink, var(--type-color));
  font-size: calc(var(--type-size) * var(--size, 1));
}
.disc {
  border-radius: 50%;
  scale: var(--disc-size, 0.95);
  transform: translate(calc(var(--slide) * 1px), calc(var(--lift) * -1px)) rotate(calc(var(--spin) * 1deg));
  background: repeating-radial-gradient(circle, var(--disc-grooveColor, #0a0a0b) 0 calc(1.2px * var(--disc-grooves, 1)), var(--disc-vinylColor, #1d1d20) calc(1.7px * var(--disc-grooves, 1)) calc(2.4px * var(--disc-grooves, 1)));
  box-shadow: 0 8px 18px rgb(70 40 0 / calc(0.45 * var(--disc-shadow, 1)));
}
/* The light stays put while the disc turns under it. */
.disc i {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  transform: rotate(calc(var(--spin) * -1deg));
  opacity: var(--disc-shine, 1);
  background: conic-gradient(from 18deg, transparent, rgba(255, 255, 255, 0.42) 7%, transparent 15%, transparent 48%, rgba(255, 255, 255, 0.3) 56%, transparent 64%);
}
.disc b {
  position: absolute;
  inset: calc((100 - var(--disc-label, 36)) / 2 * 1%);
  border-radius: 50%;
  background:
    radial-gradient(circle, var(--disc-holeColor, #ffc91f) 0 calc(var(--disc-hole, 7) * 1%), transparent calc((var(--disc-hole, 7) + 1) * 1%)),
    linear-gradient(rgb(0 0 0 / calc(0.75 * var(--disc-lines, 1))) 0 0) 50% 24% / 44% 3px no-repeat,
    linear-gradient(rgb(0 0 0 / calc(0.45 * var(--disc-lines, 1))) 0 0) 50% 76% / 30% 2px no-repeat,
    var(--label);
  box-shadow: 0 0 0 1.5px var(--disc-labelRing, rgba(0, 0, 0, 0.7));
}
.record .text {
  top: calc(var(--sleeve-size, 184) * 1px + 38px);
  height: auto;
  display: grid;
  grid-template-columns: 1fr auto;
  font: 500 15px/19px var(--pg-font);
  letter-spacing: -0.02em;
}
.text strong { grid-column: 1 / -1; font-size: calc(17px * var(--size, 1)); }
.text .artist { font-size: calc(15px * var(--size, 1)); }
.text .price { opacity: var(--price); transform: translateX(calc((1 - var(--price)) * -10px)); font-size: calc(15px * var(--size, 1)); }
`
