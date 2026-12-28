import type {PropTypeConfig_Path} from '@unseenco/backstage/propTypes'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import {PopoverHead} from '@unseenco/backstage/studio/primitives'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import React, {useMemo} from 'react'
import {editingOfPath, readPath, setPath} from './editPathProp'
import type {PathPropRef} from './editPathProp'
import {PathSettings} from './PathSettings'
import styles from './PathLanes.module.css'

/** The settings of a path, for where it is played instead of in Details. */
export function usePathSettingsPopover(
  pathRef: PathPropRef | undefined,
): ReturnType<typeof usePopover> {
  return usePopover(
    {debugName: 'pathSettings', closeWhenPointerIsDistant: false},
    () => (pathRef ? <PathSettingsPopover pathRef={pathRef} /> : <></>),
  )
}

const PathSettingsPopover: React.FC<{
  pathRef: PathPropRef
  /** Set by `PopoverPositioner`, which places the popover. */
  ref?: React.Ref<HTMLDivElement>
  style?: React.CSSProperties
}> = ({pathRef, ref, style}) => {
  const {obj, pathProp} = pathRef
  const {value, defaultValue} = usePrism(() => {
    const config = getPropConfigByPath(
      val(obj.template.configPointer),
      pathProp,
    ) as PropTypeConfig_Path | undefined
    return {
      value: readPath({obj, pathProp}),
      defaultValue: config?.default,
    }
  }, [obj, pathProp])
  const editing = useMemo(() => editingOfPath({obj, pathProp}), [obj, pathProp])
  if (!value) return null
  return (
    <BasicPopover ref={ref} style={style} className={styles.popover}>
      <PopoverHead>Path</PopoverHead>
      <div className={styles.popoverBody}>
        <PathSettings
          value={value}
          defaultValue={defaultValue}
          editing={editing}
          set={(path) => setPath(pathRef, path)}
        />
      </div>
    </BasicPopover>
  )
}
