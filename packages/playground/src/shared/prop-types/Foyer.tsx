import React, {useEffect, useMemo, useRef, useState} from 'react'
import type {IProject, ISheet} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import type {DemoShell} from '../../kit/demoShell'
import {dragToMove} from '../../kit/dragProp'
import {foyerProps, posterProps} from './posterProps'

const currencySymbols = {GBP: '£', EUR: '€', USD: '$'}

const starters = [
  {title: 'Moonrise', artwork: 'moon.svg', x: 118, y: 20},
  {title: 'Masquerade', artwork: 'mask.svg', x: 588, y: 20},
]
const extras = [
  {title: 'Daybreak', artwork: 'sun.svg', x: 353, y: 30},
  {title: 'Encore', artwork: 'mask.svg', x: 236, y: 26},
  {title: 'Afterglow', artwork: 'moon.svg', x: 470, y: 34},
]

const Poster: React.FC<{
  poster: typeof starters[number]
  project: IProject
  sheet: ISheet
  shell: DemoShell
  selected: boolean
}> = ({poster, project, sheet, shell, selected}) => {
  // Calling sheet.object() again with the same key returns the same object.
  const object = useMemo(
    () => sheet.object(`Posters / ${poster.title}`, posterProps(poster)),
    [sheet, poster],
  )
  const [values, setValues] = useState(object.value)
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
        scale: () => shell.scale,
      }),
    [object, shell],
  )

  const {position, colors, ticket} = values
  return (
    <div
      ref={ref}
      className="poster"
      data-layout={values.layout}
      data-theme={values.theme}
      data-selected={selected || undefined}
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, ${position.z}px) rotate(${values.rotation}deg)`,
        background: colors.paper.toString(),
        color: colors.ink.toString(),
      }}
    >
      <img src={project.getAssetUrl(values.artwork)} alt="" draggable={false} />
      <div
        className="poster-title"
        style={{
          fontSize: values.titleSize,
          letterSpacing: `${values.tracking}em`,
        }}
      >
        {values.title}
      </div>
      <div className="poster-ticket">
        <span>{ticket.venue}</span>
        <span>
          {currencySymbols[ticket.price.currency]}
          {ticket.price.amount.toFixed(2)}
        </span>
      </div>
      {values.soldOut && <div className="poster-stamp">Sold out</div>}
    </div>
  )
}

export const Foyer: React.FC<{project: IProject; shell: DemoShell}> = ({
  project,
  shell,
}) => {
  const sheet = useMemo(() => project.sheet('Foyer'), [project])
  const foyer = useMemo(() => sheet.props(foyerProps), [sheet])
  const [room, setRoom] = useState(foyer.value)
  const [posters, setPosters] = useState(starters)
  const [selection, setSelection] = useState(studio.selection)

  useEffect(() => foyer.onValuesChange(setRoom), [foyer])
  useEffect(() => studio.onSelectionChange(setSelection), [])

  useEffect(() => {
    const button = shell.addAction('Add poster', () =>
      setPosters((current) => {
        const next = extras[current.length - starters.length]
        return next ? [...current, next] : current
      }),
    )
    return () => button.remove()
  }, [shell])

  return (
    <div
      className="foyer"
      style={
        {
          background: room.wall.toString(),
          '--lamp': room.lamp,
        } as React.CSSProperties
      }
    >
      <div className="foyer-light" />
      {posters.map((poster) => (
        <Poster
          key={poster.title}
          poster={poster}
          project={project}
          sheet={sheet}
          shell={shell}
          selected={selection.some(
            (item) =>
              'objectKey' in item.address &&
              item.address.objectKey === `Posters / ${poster.title}`,
          )}
        />
      ))}
    </div>
  )
}
