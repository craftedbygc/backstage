import type {
  PropTypeConfig_Compound,
  PropTypeConfig_Number,
} from '@unseenco/backstage/propTypes'
import {isPropConfigComposite} from '@unseenco/backstage-shared/propTypes/utils'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import {Atom, getPointerParts} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import last from 'lodash-es/last'
import {transparentize} from 'polished'
import React, {useMemo} from 'react'
import styled from 'styled-components'
import {rowIndentationFormulaCSS} from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail/rowIndentationFormulaCSS'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import DeterminePropEditorForDetail from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {useEditingToolsForCompoundProp} from '@unseenco/backstage/studio/propEditors/useEditingToolsForCompoundProp'
import type {PropHighlighted} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/whatPropIsHighlighted'
import {whatPropIsHighlighted} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/whatPropIsHighlighted'
import {deriver} from '@unseenco/backstage/studio/utils/derive-utils'
import NumberPropEditor from '@unseenco/backstage/studio/propEditors/simpleEditors/NumberPropEditor'
import {studioChipSurfaceCss} from '@unseenco/backstage/studio/uiComponents/studioTokens'
import type {IDetailSimplePropEditorProps} from './DetailSimplePropEditor'
import {useEditingToolsForSimplePropInDetailsPanel} from '@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp'
import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import {ChevronRightOutline} from '@unseenco/backstage/studio/uiComponents/icons'
import memoizeFn from '@unseenco/backstage-shared/utils/memoizeFn'
import {collapsedMap} from './collapsedMap'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import useChordial from '@unseenco/backstage/studio/uiComponents/chordial/useChodrial'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  isSheetPropsObjectKey,
  sheetObjectPropsTooltipNamespace,
} from '@unseenco/backstage-shared/utils/sheetProps'

const Container = styled.div`
  --step: 12px;
  /* Align first-level rows with the root folder title (margin 10px). */
  --left-pad: 5px;
  ${pointerEventsAutoInNormalMode};
  --right-width: 58%;
`

const Header = styled.div<{isHighlighted: PropHighlighted}>`
  min-height: var(--studio-row-height);
  display: flex;
  align-items: stretch;
  position: relative;
  margin: calc(var(--studio-legacy-row-gap, 3px) / 2) 0;
`

const Padding = styled.div<{isVectorProp: boolean; $fullWidth?: boolean}>`
  padding-left: ${rowIndentationFormulaCSS};
  display: flex;
  align-items: center;
  /* Allow keyframe-cursor hover bg to paint; text ellipsis lives on PropName */
  overflow: visible;
  ${({isVectorProp, $fullWidth}) =>
    isVectorProp && !$fullWidth
      ? 'width: calc(100% - var(--right-width))'
      : ''};
`

const ControlIndicators = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  line-height: 0;
`

const PropName = deriver(styled.div<{
  isHighlighted: PropHighlighted
  $isTransient?: boolean
}>`
  margin-left: 4px;
  cursor: default;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 4px;
  user-select: none;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  color: ${(props) =>
    props.isHighlighted === 'self'
      ? 'var(--studio-text-focus)'
      : 'var(--studio-text-label)'};
  ${(props) => (props.$isTransient ? 'font-style: italic;' : '')}
`)

const CollapseIcon = styled.span<{isCollapsed: boolean; isVector: boolean}>`
  width: 28px;
  height: 28px;
  font-size: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;

  transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1),
    color 0.12s ease-out, opacity 0.12s ease-out;
  transform: rotateZ(${(props) => (props.isCollapsed ? 0 : 90)}deg);
  color: var(--studio-text-muted);

  /* Always visible so Dialkit-style folders remain discoverable. */
  visibility: visible;
  opacity: ${(props) =>
    (!props.isVector && props.isCollapsed) ||
    (props.isVector && !props.isCollapsed)
      ? 1
      : 0.55};

  ${Header}:hover & {
    opacity: 1;
  }

  &:hover {
    color: var(--studio-text-focus);
  }
`

const color = transparentize(0.05, `#282b2f`)

const SubProps = styled.div<{depth: number; lastSubIsComposite: boolean}>`
  display: flex;
  flex-direction: column;
  gap: var(--studio-legacy-row-gap, 3px);
`

const isVectorProp = memoizeFn((propConfig: PropTypeConfig_Compound<any>) => {
  const props = Object.entries(propConfig.props)

  return (
    props.length > 0 &&
    props.length <= 3 &&
    props.every(
      ([name, conf]) =>
        conf.type === 'number' && ['x', 'y', 'z'].includes(name),
    )
  )
})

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

  return (
    <MiniChip data-detail-prop-chip="">
      <NumberPropEditor
        editingTools={editingTools}
        propConfig={propConfig}
        value={editingTools.value}
        label={label}
        embedded
      />
    </MiniChip>
  )
}

const MiniChip = styled.div`
  flex: 1 1 0;
  min-width: 0;
  height: var(--studio-row-height);
  align-self: center;
  overflow: hidden;
  ${studioChipSurfaceCss};
`

const InputContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: stretch;
  gap: 4px;
  padding: 0 8px 0 4px;
  box-sizing: border-box;
  height: 100%;
  width: var(--right-width);
  flex-shrink: 0;
  flex-grow: 0;
`

export type ICompoundPropDetailEditorProps<
  TPropTypeConfig extends PropTypeConfig_Compound<any>,
> = {
  propConfig: TPropTypeConfig
  pointerToProp: Pointer<TPropTypeConfig['valueType']>
  obj: SheetObject
  visualIndentation: number
  /** Skip this compound's diamond + label row and show children in its place. */
  hideRootHeader?: boolean
}

function DetailCompoundPropEditor<
  TPropTypeConfig extends PropTypeConfig_Compound<any>,
>({
  pointerToProp,
  obj,
  propConfig,
  visualIndentation,
  hideRootHeader = false,
}: ICompoundPropDetailEditorProps<TPropTypeConfig>) {
  const propName =
    propConfig.label ?? (last(getPointerParts(pointerToProp).path) as string)

  const allSubs = Object.entries(propConfig.props)
  const compositeSubs = allSubs.filter(([_, conf]) =>
    isPropConfigComposite(conf),
  )
  const nonCompositeSubs = allSubs.filter(
    ([_, conf]) => !isPropConfigComposite(conf),
  )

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
  // Root folder shows the object path (was the detail panel title bar).
  const label: string = isRootProps
    ? isSheetPropsObjectKey(obj.address.objectKey)
      ? obj.sheet.address.sheetId
      : `${obj.sheet.address.sheetId} : ${activeVariant} → ${obj.address.objectKey}`
    : propName || 'Props'

  const lastSubPropIsComposite = compositeSubs.length > 0

  const isPropHighlightedD = useMemo(
    () =>
      whatPropIsHighlighted.getIsPropHighlightedD({
        ...obj.address,
        pathToProp: getPointerParts(pointerToProp).path,
      }),
    [pointerToProp],
  )

  const isTransient = obj.template.isTransientPropPath(
    getPointerParts(pointerToProp).path,
  )

  // isVectorProp is already memoized, so no need to wrap this in `useMemo()`
  const isVector = isVectorProp(propConfig)

  const isCollapsedAtom = useMemo(() => {
    if (!collapsedMap.has(pointerToProp)) {
      collapsedMap.set(pointerToProp, new Atom(isVector))
    }
    return collapsedMap.get(pointerToProp)!
  }, [pointerToProp])

  const isCollapsed = usePrism(() => {
    return isCollapsedAtom ? val(isCollapsedAtom.pointer) : isVector
  }, [isCollapsedAtom, isVector])

  // Root object folder is always open and has no chevron.
  // Flattened roots (showPropsOf) stay expanded so children replace the hidden row.
  const showCollapsed = isRootProps || hideRootHeader ? false : isCollapsed
  const childIndentation = hideRootHeader
    ? visualIndentation
    : visualIndentation + 1

  const propPath = [
    sheetObjectPropsTooltipNamespace(
      obj.address.objectKey,
      obj.sheet.address.sheetId,
    ),
    'props',
    ...getPointerParts(pointerToProp).path,
  ].join('.')
  const propTitle = isTransient ? `${propPath} (transient)` : propPath

  const {targetRef} = useChordial(() => {
    return {
      menuTitle: propTitle,
      items: tools.contextMenuItems,
    }
  })

  return (
    <Container>
      {!hideRootHeader && (
        <Header
          // @ts-ignore
          style={{'--depth': visualIndentation - 1}}
        >
          <Padding
            isVectorProp={isVector}
            $fullWidth={isRootProps || !(isVector && showCollapsed)}
          >
            <ControlIndicators>{tools.controlIndicators}</ControlIndicators>

            <Tooltip content={propTitle}>
              <PropName
                isHighlighted={isPropHighlightedD}
                $isTransient={isTransient}
                ref={targetRef}
              >
                <span>{label}</span>
              </PropName>
            </Tooltip>
            {!isRootProps && (
              <CollapseIcon
                isCollapsed={isCollapsed}
                isVector={isVector}
                onClick={() => {
                  isCollapsedAtom.set(!isCollapsedAtom.get())
                }}
              >
                <ChevronRightOutline />
              </CollapseIcon>
            )}
          </Padding>
          {isVector && showCollapsed && (
            <InputContainer>
              {[...allSubs].map(([subPropKey, subPropConfig]) => {
                return (
                  <VectorComponentEditor
                    key={'prop-' + subPropKey}
                    // @ts-ignore
                    propConfig={subPropConfig}
                    pointerToProp={pointerToProp[subPropKey] as Pointer<$FixMe>}
                    obj={obj}
                    label={subPropKey}
                  />
                )
              })}
            </InputContainer>
          )}
        </Header>
      )}

      {!showCollapsed && (
        <SubProps
          // @ts-ignore
          // Match folder title indent so the first level lines up with the root title.
          style={{'--depth': Math.max(0, visualIndentation - 1)}}
          depth={visualIndentation}
          lastSubIsComposite={lastSubPropIsComposite}
        >
          {[...nonCompositeSubs, ...compositeSubs].map(
            ([subPropKey, subPropConfig]) => {
              return (
                <DeterminePropEditorForDetail
                  key={'prop-' + subPropKey}
                  propConfig={subPropConfig}
                  pointerToProp={pointerToProp[subPropKey] as Pointer<$FixMe>}
                  obj={obj}
                  visualIndentation={childIndentation}
                />
              )
            },
          )}
        </SubProps>
      )}
    </Container>
  )
}

export default React.memo(DetailCompoundPropEditor)
