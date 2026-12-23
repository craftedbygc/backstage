import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import React from 'react'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {Pointer} from '@unseenco/backstage/dataverse'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import DeterminePropEditorForDetail from './DeterminePropEditorForDetail'
import {useVal, usePrism} from '@unseenco/backstage/react'
import uniqueKeyForAnyObject from '@unseenco/backstage-shared/utils/uniqueKeyForAnyObject'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {Link} from '@unseenco/backstage/studio/uiComponents/icons'
import styles from './DetailPanel.module.css'
import DetailHead, {detailPathOf} from './DetailHead'
import ClipsSection from '@unseenco/backstage/studio/sequenceClips/ClipsSection'
import GsapClipSequenceIndicator from '@unseenco/backstage/studio/gsap/GsapClipSequenceIndicator'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import {isGsapScrollTriggerSheetObjectKey} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'
import {getGsapStudioOutlineMenuItems} from '@unseenco/backstage/studio/gsap/gsapOutlineMenuItems'
import GsapReadOnlyDetailsPanel from '@unseenco/backstage/studio/gsap/details/GsapReadOnlyDetailsPanel'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {val} from '@unseenco/backstage/dataverse'

/** Props shown from another object (`showPropsOf`), e.g. a shared material. */
const ShowPropsOfObjectSection: React.FC<{source: SheetObject}> = ({
  source,
}) => {
  const sourceConfig = useVal(source.template.configPointer)
  const sourceTypeLabel = useVal(source.template.typeLabelPointer)

  // Skip detached sources (still held in the runtime list but no longer on the sheet).
  if (!source.sheet.getObject(source.address.objectKey)) {
    return null
  }

  const objectKey = source.address.objectKey
  const objectLabel = sheetObjectDisplayName(objectKey)

  return (
    <section className={styles.sh}>
      <Tooltip content={`Show ${objectLabel} in the details pane`}>
        <button
          type="button"
          className={styles.shHead}
          onClick={() => {
            getStudio().transaction(({stateEditors}) => {
              stateEditors.studio.historic.panels.outline.selection.set([
                source,
              ])
            })
          }}
        >
          <span className={styles.shIc}>
            <Link />
          </span>
          <span className={styles.shName}>
            <b>{objectLabel}</b>
            <span>{sourceTypeLabel ?? 'props'}</span>
          </span>
        </button>
      </Tooltip>
      <DeterminePropEditorForDetail
        key={uniqueKeyForAnyObject(source)}
        obj={source}
        pointerToProp={source.propsP as Pointer<$FixMe>}
        propConfig={sourceConfig}
        visualIndentation={1}
        hideRootHeader
      />
    </section>
  )
}

const ObjectDetails: React.FC<{
  /** TODO: add support for multiple objects (it would show their common props) */
  objects: [SheetObject]
}> = ({objects}) => {
  const obj = objects[0]
  const config = useVal(obj.template.configPointer)
  const actions = useVal(obj.template._temp_actionsPointer)
  const showPropsOf = useVal(obj.template.showPropsOfPointer)
  const gsapActions = usePrism(() => {
    if (!isGsapSheetObjectKey(obj.address.objectKey)) return []
    val(gsapStudioRegistryRevisionPointer)
    val(obj.template.project.pointers.historic.sheetsById[obj.address.sheetId])
    return getGsapStudioOutlineMenuItems(obj).map((item) => ({
      type: 'normal' as const,
      label:
        typeof item.label === 'string'
          ? item.label
          : 'Add to sequence at playhead',
      callback: () => {
        item.callback?.({} as React.MouseEvent)
      },
    }))
  }, [obj])

  const objectKey = obj.address.objectKey
  const isGsapProxy = isGsapSheetObjectKey(objectKey)
  const isGsapScrollTriggerProxy = isGsapScrollTriggerSheetObjectKey(objectKey)
  const showGsapReadOnlyDetails = isGsapProxy

  return (
    <>
      {showGsapReadOnlyDetails ? (
        <>
          <DetailHead
            path={detailPathOf(obj)}
            obj={obj}
            mark={<GsapClipSequenceIndicator sheetObject={obj} />}
          />
          <GsapReadOnlyDetailsPanel sheetObject={obj} />
        </>
      ) : (
        <DeterminePropEditorForDetail
          // we don't use the object's address as the key because if a user calls `sheet.detachObject(key)` and later
          // calls `sheet.object(key)` with the same key, we want to re-render the object details panel.
          key={uniqueKeyForAnyObject(obj)}
          obj={obj}
          pointerToProp={obj.propsP as Pointer<$FixMe>}
          propConfig={config}
          visualIndentation={1}
        />
      )}
      {!isGsapProxy && <ClipsSection sheetObject={obj} />}
      {showPropsOf.map((source) => (
        <ShowPropsOfObjectSection
          key={uniqueKeyForAnyObject(source)}
          source={source}
        />
      ))}
      {gsapActions.length > 0 && !isGsapScrollTriggerProxy ? (
        <div className={styles.pd}>
          {gsapActions.map((item) => (
            <Button key={item.label} onClick={item.callback}>
              {item.label}
            </Button>
          ))}
        </div>
      ) : null}
      {actions && Object.keys(actions).length > 0 ? (
        <div className={styles.pd}>
          {Object.entries(actions).map(([actionName, action]) => {
            return (
              <Button
                key={actionName}
                onClick={() => {
                  action(obj.publicApi)
                }}
              >
                {actionName}
              </Button>
            )
          })}
        </div>
      ) : null}
    </>
  )
}

export default ObjectDetails
