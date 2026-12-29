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
import {IsOwnRowsContext} from './shownProps'
import DetailsButtons from './detailsButtons/DetailsButtons'
import ClipsSection from '@unseenco/backstage/studio/sequenceClips/ClipsSection'
import GsapClipSequenceIndicator from '@unseenco/backstage/studio/gsap/GsapClipSequenceIndicator'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import {isGsapScrollTriggerSheetObjectKey} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'
import {getGsapStudioOutlineMenuItems} from '@unseenco/backstage/studio/gsap/gsapOutlineMenuItems'
import GsapReadOnlyDetailsPanel from '@unseenco/backstage/studio/gsap/details/GsapReadOnlyDetailsPanel'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {val} from '@unseenco/backstage/dataverse'
import {isSheetObjectVisibleInOutline} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import {isSinglePane} from '@unseenco/backstage/studio/utils/studioLayout'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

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

/** Buttons that put a GSAP or Anime.js animation on the sequence, or take it off. */
const GsapActions: React.FC<{obj: SheetObject}> = ({obj}) => {
  const items = usePrism(() => {
    val(gsapStudioRegistryRevisionPointer)
    val(obj.template.project.pointers.historic.sheetsById[obj.address.sheetId])
    return getGsapStudioOutlineMenuItems(obj)
  }, [obj])
  if (items.length === 0) return null

  return (
    <div className={styles.pd}>
      {items.map((item) => {
        const label =
          typeof item.label === 'string'
            ? item.label
            : 'Add to sequence at playhead'
        return (
          <Button
            key={label}
            onClick={() => item.callback?.({} as React.MouseEvent)}
          >
            {label}
          </Button>
        )
      })}
    </div>
  )
}

const ObjectDetails: React.FC<{
  obj: SheetObject
  /** One of several selected objects: without the pane's head and filter. */
  inSection?: boolean
  /** The filter matched the object's name, so all its props show. */
  nameMatched?: boolean
}> = ({obj, inSection, nameMatched}) => {
  const config = useVal(obj.template.configPointer)
  const showPropsOf = usePrism(
    () =>
      val(obj.template.showPropsOfPointer).filter(
        // The single pane has a folder for each object.
        (source) => !isSinglePane() || !isSheetObjectVisibleInOutline(source),
      ),
    [obj],
  )

  const objectKey = obj.address.objectKey
  const isGsapProxy = isGsapSheetObjectKey(objectKey)
  const isGsapScrollTriggerProxy = isGsapScrollTriggerSheetObjectKey(objectKey)

  return (
    <>
      {!isBackstageLiteStudio() && isGsapProxy ? (
        <>
          {!inSection && (
            <DetailHead
              path={detailPathOf(obj)}
              obj={obj}
              mark={<GsapClipSequenceIndicator sheetObject={obj} />}
            />
          )}
          <GsapReadOnlyDetailsPanel sheetObject={obj} />
        </>
      ) : (
        <IsOwnRowsContext.Provider value={true}>
          <DeterminePropEditorForDetail
            // we don't use the object's address as the key because if a user calls `sheet.detachObject(key)` and later
            // calls `sheet.object(key)` with the same key, we want to re-render the object details panel.
            key={uniqueKeyForAnyObject(obj)}
            obj={obj}
            pointerToProp={obj.propsP as Pointer<$FixMe>}
            propConfig={config}
            visualIndentation={1}
            hideRootHeader={inSection}
            ancestorMatched={nameMatched}
          />
        </IsOwnRowsContext.Provider>
      )}
      {!isBackstageLiteStudio() && !isGsapProxy && (
        <ClipsSection sheetObject={obj} />
      )}
      {showPropsOf.map((source) => (
        <ShowPropsOfObjectSection
          key={uniqueKeyForAnyObject(source)}
          source={source}
        />
      ))}
      {!isBackstageLiteStudio() && isGsapProxy && !isGsapScrollTriggerProxy && (
        <GsapActions obj={obj} />
      )}
      <DetailsButtons sheet={obj.sheet} object={obj} />
    </>
  )
}

export default ObjectDetails
