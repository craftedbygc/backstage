import type {Record} from './records'

export const FRAME = {width: 1180, height: 580}
export const PORTRAIT = {width: 600, height: 1160}

export const recordMarkup = ({title, artist, price, type}: Record) => `
<button class="record" aria-label="${title} by ${artist}">
  <span class="disc"><i></i><b></b></span>
  <span class="sleeve">${
    type
      ? `<span class="type" style="color: ${type.color}; font-size: ${type.size}px">${type.text}</span>`
      : ''
  }</span>
  <span class="text"><strong>${title}</strong><span class="artist">${artist}</span><span class="price">£${price}</span></span>
</button>
`

export const css = `
.pg-shell { background: #ffc91f; }
.pg-frame { display: grid; grid-template: 1fr 1fr / repeat(4, 1fr); }
.pg-frame[data-portrait] { grid-template: repeat(4, 1fr) / 1fr 1fr; }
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
.record > * { position: absolute; left: 24px; top: 24px; width: 184px; height: 184px; }
.sleeve {
  overflow: hidden;
  border-radius: 3px;
  background: var(--sleeve);
  transform: translateY(calc(var(--lift) * -1px)) perspective(700px) rotateY(calc(var(--open) * -1deg)) rotate(calc(var(--tilt) * 1deg));
  transform-origin: 0 50%;
  box-shadow:
    0 calc(2px + var(--lift) * 1.6px) calc(5px + var(--lift) * 2.4px) rgba(70, 40, 0, calc(0.4 - var(--lift) * 0.006)),
    inset 0 0 0 1px rgba(255, 255, 255, 0.14);
}
/* Card stock: a worn edge where the disc goes in, and a soft sheen. */
.sleeve::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, transparent 95%, rgba(0, 0, 0, 0.22) 98.5%, rgba(255, 255, 255, 0.4) 99%),
    linear-gradient(115deg, rgba(255, 255, 255, 0.2), transparent 32%, transparent 76%, rgba(0, 0, 0, 0.14));
}
.type {
  position: absolute;
  left: 8px;
  bottom: 0.06em;
  font-weight: 800;
  line-height: 0.76;
  letter-spacing: -0.08em;
}
.disc {
  border-radius: 50%;
  scale: 0.95;
  transform: translate(calc(var(--slide) * 1px), calc(var(--lift) * -1px)) rotate(calc(var(--spin) * 1deg));
  background: repeating-radial-gradient(circle, #0a0a0b 0 1.2px, #1d1d20 1.7px 2.4px);
  box-shadow: 0 8px 18px rgba(70, 40, 0, 0.45);
}
/* The light stays put while the disc turns under it. */
.disc i {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  transform: rotate(calc(var(--spin) * -1deg));
  background: conic-gradient(from 18deg, transparent, rgba(255, 255, 255, 0.42) 7%, transparent 15%, transparent 48%, rgba(255, 255, 255, 0.3) 56%, transparent 64%);
}
.disc b {
  position: absolute;
  inset: 32%;
  border-radius: 50%;
  background:
    radial-gradient(circle, #ffc91f 0 7%, transparent 8%),
    linear-gradient(rgba(0, 0, 0, 0.75) 0 0) 50% 24% / 44% 3px no-repeat,
    linear-gradient(rgba(0, 0, 0, 0.45) 0 0) 50% 76% / 30% 2px no-repeat,
    var(--label);
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.7);
}
.record .text {
  top: 222px;
  height: auto;
  display: grid;
  grid-template-columns: 1fr auto;
  font: 500 15px/19px var(--pg-font);
  letter-spacing: -0.02em;
}
.text strong { grid-column: 1 / -1; font-weight: 600; font-size: 17px; }
.text .artist { opacity: 0.68; }
.text .price { opacity: var(--price); transform: translateX(calc((1 - var(--price)) * -10px)); font-weight: 600; }
`
