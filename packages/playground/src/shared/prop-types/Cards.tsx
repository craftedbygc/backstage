import React, {useEffect, useMemo, useRef, useState} from 'react'
import type {IProject, ISheet} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import type {DemoShell} from '../../kit/demoShell'
import {dragToMove} from '../../kit/dragProp'
import {cardProps, tableProps} from './cardProps'
import type {Starter} from './cardProps'

const currencySymbols = {GBP: '£', EUR: '€', USD: '$'}

const starters: Starter[] = [
  {title: 'Bloom', artwork: 'bloom.jpg', number: 12, x: -330, finish: 'holo'},
  {title: 'Corona', artwork: 'eclipse.jpg', number: 7, x: 0, finish: 'matte'},
  {title: 'Orb', artwork: 'orb.jpg', number: 141, x: 330, finish: 'chrome'},
]
const extras: Starter[] = [
  {title: 'Flute', artwork: 'fluted.jpg', number: 58, x: -170, finish: 'holo'},
  {title: 'Ridge', artwork: 'contour.jpg', number: 3, x: 170, finish: 'matte'},
]

const Card: React.FC<{
  card: Starter
  project: IProject
  sheet: ISheet
  scale: () => number
  selected: boolean
}> = ({card, project, sheet, scale, selected}) => {
  // Calling sheet.object() again with the same key returns the same object.
  const object = useMemo(
    () => sheet.object(`Cards / ${card.title}`, cardProps(card)),
    [sheet, card],
  )
  const [values, setValues] = useState(object.value)
  // The card leans towards the pointer, on top of its own rotation.
  const [lean, setLean] = useState({x: 0, y: 0})
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => object.onValuesChange(setValues), [object])

  useEffect(
    () =>
      dragToMove({
        element: ref.current!,
        studio,
        object,
        get: () => object.value.position,
        pointer: object.props.position,
        scale,
      }),
    [object, scale],
  )

  const onPointerMove = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    setLean({
      x: ((event.clientY - box.top) / box.height - 0.5) * -16,
      y: ((event.clientX - box.left) / box.width - 0.5) * 20,
    })
  }

  const {position, rotation, colors, edition} = values
  const turnX = rotation.x + lean.x
  const turnY = rotation.y + lean.y
  return (
    <div
      ref={ref}
      className="card"
      data-layout={values.layout}
      data-finish={values.finish}
      data-theme={values.theme}
      data-selected={selected || undefined}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setLean({x: 0, y: 0})}
      style={
        {
          transform: `translate3d(${position.x}px, ${position.y}px, ${position.z}px)`,
          '--turn': `rotateZ(${rotation.z}deg) rotateX(${turnX}deg) rotateY(${turnY}deg)`,
          // Where the light lands on the foil.
          '--shift-x': `${50 + turnY * 2.4 + rotation.z}%`,
          '--shift-y': `${50 - turnX * 2.4}%`,
          '--shine': values.shine,
          '--ink': colors.ink.toString(),
          '--edge': colors.edge.toString(),
        } as React.CSSProperties
      }
    >
      <div className="card-body">
        <div className="face front">
          <img
            src={project.getAssetUrl(values.artwork)}
            alt=""
            draggable={false}
          />
          <div className="foil" />
          <div className="glare" />
          <div className="card-text">
            <div className="row">
              <span>Phenomena</span>
              <span>
                {String(edition.number).padStart(3, '0')}/{edition.of}
              </span>
            </div>
            <div
              className="card-title"
              style={{
                fontSize: values.titleSize,
                letterSpacing: `${values.tracking}em`,
              }}
            >
              {values.title}
            </div>
            <div className="row">
              <span>Lithograph on foil</span>
              <span className={values.sold ? 'sold' : undefined}>
                {values.sold
                  ? 'Sold'
                  : currencySymbols[edition.price.currency] +
                    edition.price.amount.toFixed(0)}
              </span>
            </div>
          </div>
        </div>
        <div className="face back">
          <span>P</span>
        </div>
      </div>
    </div>
  )
}

export const Cards: React.FC<{
  project: IProject
  shell: DemoShell
  scale: () => number
}> = ({project, shell, scale}) => {
  const sheet = useMemo(() => project.sheet('Table'), [project])
  const table = useMemo(() => sheet.props(tableProps), [sheet])
  const [cards, setCards] = useState(starters)
  const [selection, setSelection] = useState(studio.selection)

  useEffect(
    () =>
      table.onValuesChange((v) => {
        shell.root.style.setProperty('--surface', v.surface.toString())
        shell.root.style.setProperty('--light', v.light.toString())
        shell.root.style.setProperty('--brightness', String(v.brightness))
      }),
    [table, shell],
  )
  useEffect(() => studio.onSelectionChange(setSelection), [])

  useEffect(() => {
    const button = shell.addAction('Add card', () =>
      setCards((current) => {
        const next = extras[current.length - starters.length]
        if (current.length === starters.length + extras.length - 1) {
          button.disabled = true
        }
        return next ? [...current, next] : current
      }),
    )
    return () => button.remove()
  }, [shell])

  return (
    <>
      {cards.map((card) => (
        <Card
          key={card.title}
          card={card}
          project={project}
          sheet={sheet}
          scale={scale}
          selected={selection.some(
            (item) =>
              'objectKey' in item.address &&
              item.address.objectKey === `Cards / ${card.title}`,
          )}
        />
      ))}
    </>
  )
}
