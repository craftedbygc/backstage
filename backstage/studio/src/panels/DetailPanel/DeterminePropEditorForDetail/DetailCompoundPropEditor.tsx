import type {
  PropGroup,
  PropTypeConfig_Compound,
  PropTypeConfig_Number,
} from '@unseenco/backstage/propTypes'
import {isPropConfigComposite} from '@unseenco/backstage-shared/propTypes/utils'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import {getPointerParts} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import last from 'lodash-es/last'
import React, {useContext} from 'react'
import DeterminePropEditorForDetail from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {useEditingToolsForCompoundProp} from '@unseenco/backstage/studio/propEditors/useEditingToolsForCompoundProp'
import {usePropHighlight} from './usePropHighlight'
import {CommonPropsContext} from '@unseenco/backstage/studio/propEditors/commonProps/CommonPropsContext'
import NumberPropEditor from '@unseenco/backstage/studio/propEditors/simpleEditors/NumberPropEditor'
import type {IDetailSimplePropEditorProps} from './DetailSimplePropEditor'
import {useEditingToolsForSimplePropInDetailsPanel} from '@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {collapsedInCommon, collapsedInObject} from './collapsedMap'
import {setAllCompoundsCollapsed} from './collapseAllCompounds'
import {isVectorProp} from './isVectorProp'
import {usePlacedDetailsButtons} from '@unseenco/backstage/studio/panels/DetailPanel/detailsButtons/DetailsButtons'
import {useShownPropRef} from '@unseenco/backstage/studio/panels/DetailPanel/shownProps'
import {
  DetailFilterField,
  propSubtreeMatches,
  useDetailFilterQuery,
} from '@unseenco/backstage/studio/panels/DetailPanel/detailFilter'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'
import styles from './detailRows.module.css'
import DetailHead, {
  detailPathOf,
} from '@unseenco/backstage/studio/panels/DetailPanel/DetailHead'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import useChordial from '@unseenco/backstage/studio/uiComponents/chordial/useChodrial'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {describeSharing} from '@unseenco/backstage/studio/utils/sharedProps'
import {
  isSheetPropsObjectKey,
  sheetObjectPropsTooltipNamespace,
} from '@unseenco/backstage-shared/utils/sheetProps'

/** Props that several objects have in common collapse apart from their own. */
const useCollapsedProps = () =>
  useContext(CommonPropsContext) ? collapsedInCommon : collapsedInObject

function VectorComponentEditor<TPropTypeConfig extends PropTypeConfig_Number>({
  propConfig,
  pointerToProp,
  obj,
  label,
}: IDetailSimplePropEditorProps<TPropTypeConfig> & {label: string}) {
  const editingTools = useEditingToolsForSimplePropInDetailsPanel(
    pointerToProp,
    obj,
    propConfig,
  )

  const onKeyframe =
    editingTools.type === 'Sequenced' && !!editingTools.nearbyKeyframes.cur

  const {clipNote, valueSource} = editingTools
  const shownPropRef = useShownPropRef(pointerToProp)

  return (
    <Tooltip content={clipNote?.label} disabled={!clipNote}>
      <div
        ref={shownPropRef}
        className={styles.mini}
        data-detail-prop-chip=""
        data-kfd={onKeyframe ? '' : undefined}
        data-overridden={valueSource?.overridden ? '' : undefined}
        data-clip={clipNote?.mode}
      >
        <div className={styles.lock} inert={clipNote?.mode === 'replace'}>
          <NumberPropEditor
            editingTools={editingTools}
            propConfig={propConfig}
            value={editingTools.value}
            mixed={editingTools.mixed}
            label={label}
            embedded
          />
        </div>
      </div>
    </Tooltip>
  )
}

/** A heading over some of a compound's props. It has no prop of its own. */
function PropGroupRows({
  group,
  compound,
  propConfig,
  heldOpen,
  children,
}: {
  group: PropGroup
  compound: Pointer<$FixMe>
  propConfig: PropTypeConfig_Compound<$FixMe>
  /** The details filter matched something in it. */
  heldOpen: boolean
  children: React.ReactNode[]
}) {
  const collapsedProps = useCollapsedProps()
  const collapsedAtom = collapsedProps.ofGroup(compound, group)
  const isCollapsed = useVal(collapsedAtom.pointer) && !heldOpen
  const toggle = (e: React.MouseEvent) => {
    const next = !collapsedAtom.get()
    // Shift: every group of this compound follows.
    if (e.shiftKey) {
      for (const sibling of propConfig.groups ?? []) {
        collapsedProps.ofGroup(compound, sibling).set(next)
      }
    }
    collapsedAtom.set(next)
  }

  return (
    <>
      <div className={styles.grph} data-prop-group="" onClick={toggle}>
        <button
          type="button"
          className={styles.tw}
          data-collapsed={isCollapsed ? '' : undefined}
          aria-expanded={!isCollapsed}
          aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${group.label}`}
        >
          <TwistIcon />
        </button>
        <span className={styles.name}>{group.label}</span>
        <span className={styles.count}>{group.props.length}</span>
      </div>
      {!isCollapsed && <div className={styles.nest}>{children}</div>}
    </>
  )
}

type ICompoundPropDetailEditorProps<
  TPropTypeConfig extends PropTypeConfig_Compound<any>,
> = {
  propConfig: TPropTypeConfig
  pointerToProp: Pointer<TPropTypeConfig['valueType']>
  obj: SheetObject
  visualIndentation: number
  /** Skip this compound's diamond + label row and show children in its place. */
  hideRootHeader?: boolean
  /** A parent's name matched the details filter, so its children all show. */
  ancestorMatched?: boolean
}

function DetailCompoundPropEditor<
  TPropTypeConfig extends PropTypeConfig_Compound<any>,
>({
  pointerToProp,
  obj,
  propConfig,
  visualIndentation,
  hideRootHeader = false,
  ancestorMatched = false,
}: ICompoundPropDetailEditorProps<TPropTypeConfig>) {
  const propName =
    propConfig.label ?? (last(getPointerParts(pointerToProp).path) as string)

  const allSubs = Object.entries(propConfig.props)

  const tools = useEditingToolsForCompoundProp(
    pointerToProp as $FixMe,
    obj,
    propConfig,
  )

  const isRootProps = getPointerParts(pointerToProp).path.length === 0
  const activeVariant = usePrism(
    () => getStudioActiveSequenceVariant(obj.sheet.address),
    [obj.sheet.address],
  )
  const sharedWith = usePrism(
    () => (isRootProps ? describeSharing(obj.template) : []),
    [obj, isRootProps],
  )
  const label: string = propName || 'Props'
  const rootTitle = isSheetPropsObjectKey(obj.address.objectKey)
    ? obj.sheet.address.sheetId
    : `${obj.sheet.address.sheetId} : ${activeVariant} → ${obj.address.objectKey}`

  const isPropHighlightedD = usePropHighlight(obj, pointerToProp)

  const isTransient = obj.template.isTransientPropPath(
    getPointerParts(pointerToProp).path,
  )

  // isVectorProp is already memoized, so no need to wrap this in `useMemo()`
  const isVector = isVectorProp(propConfig)

  const collapsedProps = useCollapsedProps()
  const isCollapsedAtom = collapsedProps.ofCompound(pointerToProp, isVector)
  const isCollapsed = useVal(isCollapsedAtom.pointer)

  // Root object folder is always open and has no chevron.
  // Flattened roots (showPropsOf) stay expanded so children replace the hidden row.
  // While filtering, everything on the way to a match is held open.
  const query = useDetailFilterQuery()
  const filtering = query !== ''
  const showCollapsed =
    isRootProps || hideRootHeader || filtering ? false : isCollapsed
  const showAll =
    ancestorMatched ||
    (filtering &&
      !isRootProps &&
      !hideRootHeader &&
      matchesOutlineQuery(query, label))
  const childIndentation = hideRootHeader
    ? visualIndentation
    : visualIndentation + 1

  const commonProps = useContext(CommonPropsContext)
  const propPath = [
    commonProps?.name ??
      sheetObjectPropsTooltipNamespace(
        obj.address.objectKey,
        obj.sheet.address.sheetId,
      ),
    'props',
    ...getPointerParts(pointerToProp).path,
  ].join('.')
  const propTitle = isDetailsOnly()
    ? label
    : isTransient
      ? `${propPath} (transient)`
      : propPath

  const {targetRef} = useChordial(() => {
    return {
      menuTitle: propTitle,
      items: tools.contextMenuItems,
    }
  })

  const isHighlighted = useVal(isPropHighlightedD)
  const buttonsNextTo = usePlacedDetailsButtons(
    obj,
    getPointerParts(pointerToProp).path,
  )
  const shownPropRef = useShownPropRef(pointerToProp as $FixMe)
  const toggleCollapsed = (e?: React.MouseEvent) => {
    // Shift: every compound in the pane follows what this one is about to do.
    const next = !isCollapsedAtom.get()
    // Shift: every compound under this one follows.
    if (e?.shiftKey) {
      setAllCompoundsCollapsed(
        pointerToProp as $FixMe,
        propConfig,
        next,
        collapsedProps,
      )
    }
    isCollapsedAtom.set(next)
  }

  /** Rows of some of the subs, plain props before compounds. */
  const renderSubs = (subs: typeof allSubs, groupMatched = false) =>
    [
      ...subs.filter(([, conf]) => !isPropConfigComposite(conf)),
      ...subs.filter(([, conf]) => isPropConfigComposite(conf)),
    ]
      .filter(
        ([subPropKey, subPropConfig]) =>
          !filtering ||
          showAll ||
          groupMatched ||
          propSubtreeMatches(query, subPropKey, subPropConfig),
      )
      .flatMap(([subPropKey, subPropConfig]) => [
        buttonsNextTo('before', [subPropKey]),
        <DeterminePropEditorForDetail
          key={'prop-' + subPropKey}
          propConfig={subPropConfig}
          pointerToProp={pointerToProp[subPropKey] as Pointer<$FixMe>}
          obj={obj}
          visualIndentation={childIndentation}
          ancestorMatched={showAll || groupMatched}
        />,
        buttonsNextTo('after', [subPropKey]),
      ])

  const groups = propConfig.groups ?? []
  const groupedKeys = new Set(groups.flatMap((group) => group.props))
  const children = [
    ...renderSubs(allSubs.filter(([key]) => !groupedKeys.has(key))),
    ...groups.flatMap((group) => {
      const rows = renderSubs(
        group.props.map((key) => [key, propConfig.props[key]]),
        filtering && matchesOutlineQuery(query, group.label),
      )
      if (rows.length === 0) return []
      return [
        <PropGroupRows
          key={'group-' + group.label}
          group={group}
          compound={pointerToProp as $FixMe}
          propConfig={propConfig}
          heldOpen={filtering}
        >
          {rows}
        </PropGroupRows>,
      ]
    }),
  ]

  // showPropsOf: the children stand in for this compound's own row.
  if (hideRootHeader) {
    return (
      <div className={styles.list}>
        {isRootProps && buttonsNextTo('before', 'root')}
        {children}
        {isRootProps && buttonsNextTo('after', 'root')}
      </div>
    )
  }

  if (isRootProps) {
    return (
      <>
        <DetailHead
          path={detailPathOf(obj)}
          obj={obj}
          title={rootTitle}
          mark={tools.controlIndicators}
          actions={tools.contextMenuItems}
          sharedWith={sharedWith}
          ref={targetRef}
        />
        <div className={styles.filter}>
          <DetailFilterField />
        </div>
        <div className={styles.props}>
          {buttonsNextTo('before', 'root')}
          {children}
          {filtering && children.length === 0 && (
            <div className={styles.noMatch}>No matching properties</div>
          )}
          {buttonsNextTo('after', 'root')}
        </div>
      </>
    )
  }

  const twist = (
    <button
      type="button"
      className={styles.tw}
      data-collapsed={showCollapsed ? '' : undefined}
      aria-expanded={!showCollapsed}
      aria-label={showCollapsed ? `Expand ${label}` : `Collapse ${label}`}
      onClick={toggleCollapsed}
    >
      <TwistIcon />
    </button>
  )

  const name = (
    <Tooltip content={propTitle} disabled={isDetailsOnly()}>
      <span
        className={styles.name}
        data-highlighted={isHighlighted || undefined}
        ref={targetRef}
      >
        {label}
      </span>
    </Tooltip>
  )

  // Anywhere on the title row toggles, except the mark and the chevron itself.
  const onTitleClick = (e: React.MouseEvent) => {
    if ((e.target as Element).closest('button, [data-prop-mark]')) return
    toggleCollapsed(e)
  }

  // A collapsed x/y/z vector edits its parts inline, so their buttons go around
  // its row.
  if (isVector && showCollapsed) {
    const parts = Object.keys(propConfig.props)
    return (
      <>
        {buttonsNextTo('before', parts)}
        <div
          ref={shownPropRef}
          className={styles.row}
          data-prop-row=""
          data-transient={isTransient ? '' : undefined}
        >
          <span className={styles.gut}>{tools.controlIndicators}</span>
          <span className={styles.plbl} onClick={onTitleClick}>
            {twist}
            {name}
          </span>
          <div className={styles.vec}>
            {allSubs.map(([subPropKey, subPropConfig]) => (
              <VectorComponentEditor
                key={'prop-' + subPropKey}
                // @ts-ignore
                propConfig={subPropConfig}
                pointerToProp={pointerToProp[subPropKey] as Pointer<$FixMe>}
                obj={obj}
                label={subPropKey}
              />
            ))}
          </div>
        </div>
        {buttonsNextTo('after', parts)}
      </>
    )
  }

  return (
    <>
      <div
        ref={shownPropRef}
        className={styles.grph}
        data-prop-row=""
        onClick={onTitleClick}
        data-transient={isTransient ? '' : undefined}
      >
        <span className={styles.gut}>{tools.controlIndicators}</span>
        {twist}
        {name}
        <span className={styles.count}>{allSubs.length}</span>
      </div>
      {!showCollapsed && <div className={styles.nest}>{children}</div>}
    </>
  )
}

export const TwistIcon: React.FC = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m4 6 4 4 4-4" />
  </svg>
)

export default React.memo(DetailCompoundPropEditor)
