import {val} from '@unseenco/backstage/dataverse'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {usePrism} from '@unseenco/backstage/react'
import {aheadDistance} from '@unseenco/backstage-shared/paths/createPathLook'
import {getPathSampler} from '@unseenco/backstage-shared/paths/createPathSampler'
import {
  listLookKeys,
  removeLookKey,
  updateLookKey,
} from '@unseenco/backstage-shared/paths/editPath'
import {targetLikeNow} from '@unseenco/backstage-shared/paths/editPathAtTime'
import type {
  PathLookTarget,
  PathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
import {positionInValues} from '@unseenco/backstage-shared/sequence/pathOnObject'
import {
  Button,
  FieldLabel,
  IconButton,
  PopoverFoot,
  PopoverHead,
  SegmentedControl,
  Tooltip,
} from '@unseenco/backstage/studio/primitives'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import usePopover, {
  useKeepParentPopoverOpen,
} from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import {Eyedropper} from '@unseenco/backstage/studio/uiComponents/icons'
import BasicSelect from '@unseenco/backstage/studio/uiComponents/form/BasicSelect'
import React, {useEffect, useMemo, useRef, useState} from 'react'
import {editPath, editingOfPath, readPath} from './editPathProp'
import type {PathPropRef} from './editPathProp'
import {canPickObjects, startPickingObject} from './objectPicking'
import {PathNumberField} from './PathNumberField'
import {positionsOnSheetOf} from './pathLane'
import styles from './PathLanes.module.css'

const DEGREES = 180 / Math.PI

/** The popover that says what a look key looks at. */
export function useLookKeyPopover(
  pathRef: PathPropRef,
  keyId: string,
): ReturnType<typeof usePopover> {
  const popover = usePopover(
    // An object can be picked in the scene, which is far from it
    {debugName: 'pathLookKey', closeWhenPointerIsDistant: false},
    () => (
      <LookKeyPopover
        pathRef={pathRef}
        keyId={keyId}
        onRequestClose={() => popover.close('done')}
      />
    ),
  )
  return popover
}

/** The objects a path can look at: everything on its sheet that is somewhere. */
function listLookableObjects({obj}: PathPropRef): string[] {
  return Object.values(val(obj.sheet.objectsP))
    .filter(
      (other) =>
        other &&
        other !== obj &&
        positionInValues(val(other.getUnsequencedValues())),
    )
    .map((other) => other!.address.objectKey as string)
    .sort((a, b) => a.localeCompare(b))
}

/** An object from a list, or by clicking it in the scene. */
const ObjectField: React.FC<{
  value: string
  objects: string[]
  sheet: Sheet
  onChange: (objectKey: string) => void
}> = ({value, objects, sheet, onChange}) => {
  const canPick = usePrism(canPickObjects, [])
  const [picking, setPicking] = useState<{hovered?: string}>()
  const [button, setButton] = useState<HTMLButtonElement | null>(null)
  const isPicking = picking !== undefined
  useKeepParentPopoverOpen(isPicking)

  const latest = useRef({objects, onChange})
  latest.current = {objects, onChange}
  useEffect(() => {
    if (!isPicking) return
    return startPickingObject({
      accepts: ({address}) =>
        address.sheetId === sheet.address.sheetId &&
        address.sheetInstanceId === sheet.address.sheetInstanceId &&
        address.projectId === sheet.address.projectId &&
        latest.current.objects.includes(address.objectKey),
      opener: button,
      onHover: (object) => setPicking({hovered: object?.address.objectKey}),
      onEnd(picked) {
        setPicking(undefined)
        if (picked) latest.current.onChange(picked.address.objectKey)
      },
    })
  }, [isPicking, sheet, button])

  return (
    <div>
      <div className={styles.object}>
        {/* The menu is as wide as the chip it is in */}
        <div className={styles.select} data-detail-prop-chip="">
          <BasicSelect
            aria-label="Object"
            value={value}
            options={Object.fromEntries(
              [...new Set([value, ...objects])].map((k) => [k, k]),
            )}
            onChange={onChange}
          />
        </div>
        {canPick && (
          <Tooltip content="Pick an object in the scene">
            <IconButton
              ref={setButton}
              size="sm"
              label="Pick an object in the scene"
              selected={isPicking}
              onClick={() => setPicking(isPicking ? undefined : {})}
            >
              <Eyedropper />
            </IconButton>
          </Tooltip>
        )}
      </div>
      {picking && (
        <p className={styles.help}>
          {picking.hovered ?? 'Click an object in the scene. Escape cancels.'}
        </p>
      )}
    </div>
  )
}

const LookKeyPopover: React.FC<{
  pathRef: PathPropRef
  keyId: string
  onRequestClose: () => void
  /** Set by `PopoverPositioner`, which places the popover. */
  ref?: React.Ref<HTMLDivElement>
  style?: React.CSSProperties
}> = ({pathRef, keyId, onRequestClose, ref, style}) => {
  const {path, objects} = usePrism(
    () => ({
      path: readPath(pathRef),
      objects: listLookableObjects(pathRef),
    }),
    [pathRef],
  )
  const editing = useMemo(() => editingOfPath(pathRef), [pathRef])
  const found = path && listLookKeys(path).find(({key}) => key.id === keyId)
  if (!path || !found) return null
  const {key, time} = found
  const {to} = key
  const isLast = path.look[path.look.length - 1].id === keyId
  const turns = !isLast || (path.closed && path.look.length > 1)

  const withTarget = (p: PathValue, target: PathLookTarget) =>
    updateLookKey(p, keyId, {to: target})

  const setType = (type: PathLookTarget['type']) => {
    if (type === to.type) return
    const next = (): PathLookTarget => {
      if (type === 'ahead') return {type}
      if (type === 'object') return {type, key: objects[0]}
      return targetLikeNow(type, path, time, positionsOnSheetOf(pathRef))
    }
    editPath(pathRef, (p) => withTarget(p, next()))
  }

  const types: Array<{
    value: PathLookTarget['type']
    label: string
    disabled?: boolean
  }> = [
    {value: 'ahead', label: 'Ahead'},
    {value: 'point', label: 'Point'},
    {
      value: 'object',
      label: 'Object',
      disabled: objects.length === 0 && to.type !== 'object',
    },
    {value: 'angle', label: 'Angle'},
  ]

  return (
    <BasicPopover ref={ref} style={style} className={styles.popover}>
      <PopoverHead>Look at</PopoverHead>
      <div className={styles.popoverBody} data-testid="path-look-popover">
        <SegmentedControl
          aria-label="What it looks at"
          className={styles.wide}
          value={to.type}
          onChange={setType}
          options={types}
        />
        {to.type === 'ahead' && (
          <PathNumberField
            editing={editing}
            label="How far ahead"
            value={aheadDistance(to, getPathSampler(path).curve)}
            limits={[0.01, Infinity]}
            edit={(p, distance) => withTarget(p, {type: 'ahead', distance})}
          />
        )}
        {to.type === 'point' && (
          <div className={styles.three}>
            {['X', 'Y', 'Z'].map((label, axis) => (
              <PathNumberField
                key={label}
                editing={editing}
                label={label}
                value={to.pos[axis]}
                edit={(p, v) => {
                  const pos: typeof to.pos = [...to.pos]
                  pos[axis] = v
                  return withTarget(p, {type: 'point', pos})
                }}
              />
            ))}
          </div>
        )}
        {to.type === 'object' && (
          <ObjectField
            value={to.key}
            objects={objects}
            sheet={pathRef.obj.sheet}
            onChange={(objectKey) =>
              editPath(pathRef, (p) =>
                withTarget(p, {type: 'object', key: objectKey}),
              )
            }
          />
        )}
        {to.type === 'object' && !objects.includes(to.key) && (
          <p className={styles.help}>
            This object is not on the page, so the path looks ahead instead.
          </p>
        )}
        {to.type === 'angle' && (
          <div className={styles.three}>
            {(
              [
                ['Yaw', 'yaw'],
                ['Pitch', 'pitch'],
                ['Roll', 'roll'],
              ] as const
            ).map(([label, name]) => (
              <PathNumberField
                key={name}
                editing={editing}
                label={label}
                unit="°"
                step={0.5}
                precision={1}
                value={(to[name] ?? 0) * DEGREES}
                edit={(p, v) => withTarget(p, {...to, [name]: v / DEGREES})}
              />
            ))}
          </div>
        )}
        {turns && (
          <div>
            <FieldLabel>Turn to the next key</FieldLabel>
            <SegmentedControl
              aria-label="Which way to turn to the next key"
              className={styles.wide}
              value={key.turn ?? 'auto'}
              onChange={(turn) =>
                editPath(pathRef, (p) =>
                  updateLookKey(p, keyId, {
                    turn: turn === 'auto' ? undefined : turn,
                  }),
                )
              }
              options={[
                {value: 'left', label: 'Left'},
                {value: 'auto', label: 'Shortest'},
                {value: 'right', label: 'Right'},
              ]}
            />
          </div>
        )}
      </div>
      <PopoverFoot>
        <Button
          variant="quiet"
          onClick={() => {
            onRequestClose()
            editPath(pathRef, (p) => removeLookKey(p, keyId))
          }}
        >
          Delete
        </Button>
      </PopoverFoot>
    </BasicPopover>
  )
}
