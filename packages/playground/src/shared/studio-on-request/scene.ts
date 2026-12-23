export const backdrop = `
<div class="room">
  <div class="spill"></div>
  <div class="doorway"><div class="door"><i></i></div></div>
</div>
`

export const markup = `
<div class="copy">
  <h2></h2>
  <p></p>
</div>
`

/** The door is hung on the left, so its light falls to the right. */
export const css = `
.room {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(transparent 78%, rgba(0, 0, 0, 0.42) 78%),
    radial-gradient(ellipse 60% 80% at 74% 60%, color-mix(in srgb, var(--light) calc(var(--power) * 34%), transparent), transparent),
    var(--wall);
}
.doorway {
  position: absolute;
  left: 66%;
  bottom: 22%;
  width: min(22vw, 30vh);
  height: min(46vw, 62vh);
  background: linear-gradient(color-mix(in srgb, var(--light) 82%, white), var(--light));
  box-shadow: 0 0 calc(var(--power) * 120px) color-mix(in srgb, var(--light) 60%, transparent);
  perspective: 900px;
}
.door {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, #0c0f1c, var(--door));
  transform: rotateY(calc(var(--open) * -1deg));
  transform-origin: left;
}
.door i {
  position: absolute;
  right: 9%;
  top: 50%;
  width: 5%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--light);
}
.spill {
  position: absolute;
  left: 66%;
  top: 78%;
  width: min(22vw, 30vh);
  height: 22%;
  background: linear-gradient(var(--light), transparent);
  opacity: calc(var(--power) * 0.75);
  transform: skewX(var(--slant));
  transform-origin: top;
}
.copy {
  position: absolute;
  left: clamp(18px, 6cqw, 90px);
  top: 50%;
  translate: 0 -50%;
}
.copy h2 {
  margin: 0;
  font-size: calc(min(11cqw, 24cqh) * var(--size, 1));
  white-space: pre-line;
}
.copy p {
  max-width: 34ch;
  margin: 1.4em 0 0;
  font-size: calc(clamp(12px, 1.5cqw, 19px) * var(--size, 1));
}
`
