import React, {useEffect, useMemo, useRef} from 'react'
import {val} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import type Project from '@unseenco/backstage/projects/Project'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {isSheetObject} from '@unseenco/backstage-shared/instanceTypes'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import uniqueKeyForAnyObject from '@unseenco/backstage-shared/utils/uniqueKeyForAnyObject'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import {useDetailFilterQuery} from '@unseenco/backstage/studio/panels/DetailPanel/detailFilter'
import DetailsButtons from '@unseenco/backstage/studio/panels/DetailPanel/detailsButtons/DetailsButtons'
import DeterminePropEditorForDetail from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail'
import {TwistIcon} from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail/DetailCompoundPropEditor'
import ObjectDetails from '@unseenco/backstage/studio/panels/DetailPanel/ObjectDetails'
import {
  IsOwnRowsContext,
  onSectionNeeded,
} from '@unseenco/backstage/studio/panels/DetailPanel/shownProps'
import {
  RowOverrideDot,
  RowSharedMark,
  RowUnsavedDot,
} from '@unseenco/backstage/studio/panels/OutlinePanel/BaseItem'
import {
  NewObjectButton,
  useFactoryNames,
  useNewObject,
} from '@unseenco/backstage/studio/panels/OutlinePanel/NewObject'
import {getObjectRowMenuItems} from '@unseenco/backstage/studio/panels/OutlinePanel/objectRowMenuItems'
import {
  buildObjectTree,
  sortNamespaceEntries,
} from '@unseenco/backstage/studio/panels/OutlinePanel/objectTree'
import {useCollapseStateInOutlinePanel} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import type {NamespacedObjects} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {SegmentedControl} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'
import {objectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/objectHasDivergedFromSavedState'
import {DIVERGED_FROM_SAVED_STATE_TITLE} from '@unseenco/backstage/studio/propEditors/savedStateTitles'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {
  gsapKindBadgeForSheetObject,
  libraryOfSheetObject,
  renderGsapListLabel,
} from '@unseenco/backstage/studio/gsap/GsapKindBadge'
import BasicSelect from '@unseenco/backstage/studio/uiComponents/form/BasicSelect'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import {
  getStudioActiveSequenceVariant,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {describeSharing} from '@unseenco/backstage/studio/utils/sharedProps'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {isObjectOverriddenInVariant} from '@unseenco/backstage/studio/utils/variantObjectOverrides'
import {openFoldersTo, setFolderOpen, useFolderOpen} from './folderState'
import {
  readListedObjects,
  readListedProjects,
  readSheetContent,
} from './listedObjects'
import styles from './SinglePane.module.css'

/** Each open object follows its values, so more than a few start closed. */
const maxOpenAtFirst = 3

/** More variants than this are in a menu. */
const maxVariantsInRow = 3

/** Where each object's title is, to bring the selected one into view. */
const titleElements = new Map<SheetObject, HTMLElement>()

/** An object selected elsewhere, such as in a 3D scene, is opened and shown. */
function useRevealSelected() {
  const selected = usePrism(
    () => getOutlineSelection().filter(isSheetObject).at(-1),
    [],
  )
  const last = useRef<SheetObject | undefined>(undefined)
  useEffect(() => {
    if (selected === last.current) return
    last.current = selected
    if (!selected || isSheetPropsObjectKey(selected.address.objectKey)) return
    openFoldersTo(selected)
    const frame = requestAnimationFrame(() =>
      titleElements.get(selected)?.scrollIntoView({block: 'nearest'}),
    )
    return () => cancelAnimationFrame(frame)
  }, [selected])
  useEffect(() => onSectionNeeded(openFoldersTo), [])
}

const Folder: React.FC<{
  label: React.ReactNode
  /** Said quietly after the label. */
  note?: string
  isOpen: boolean
  onToggle: (isOpen: boolean) => void
  /** At the end of the title. */
  end?: React.ReactNode
  isSelected?: boolean
  titleRef?: React.Ref<HTMLDivElement>
  children: React.ReactNode
}> = ({label, note, isOpen, onToggle, end, isSelected, titleRef, children}) => (
  <section className={styles.folder} data-testid="SinglePane-Folder">
    <div
      ref={titleRef}
      className={styles.title}
      data-selected={isSelected ? '' : undefined}
    >
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={isOpen}
        onClick={() => onToggle(!isOpen)}
      >
        <TwistIcon />
        <b>{label}</b>
        {note && <span>{note}</span>}
      </button>
      {end}
    </div>
    {isOpen && <div className={styles.content}>{children}</div>}
  </section>
)

/** An object, the folder with its name, or both in one. */
const TreeFolder: React.FC<{
  label: string
  path: string[]
  sheet: Sheet
  object?: SheetObject
  nested?: NamespacedObjects
  objectsStartOpen: boolean
}> = ({label, path, sheet, object, nested, objectsStartOpen}) => {
  const node = {sheet, path, object}
  const query = useDetailFilterQuery()
  const isOpen = useFolderOpen(node, objectsStartOpen) || query !== ''
  const content = (
    <>
      {object && (
        <ObjectDetails
          obj={object}
          inSection
          nameMatched={
            query !== '' && matchesOutlineQuery(query, object.address.objectKey)
          }
        />
      )}
      {nested && (
        <Tree
          tree={nested}
          path={path}
          sheet={sheet}
          objectsStartOpen={objectsStartOpen}
        />
      )}
    </>
  )
  const props = {
    isOpen,
    onToggle: (open: boolean) => setFolderOpen(node, open),
    children: content,
  }
  return object ? (
    <ObjectFolder {...props} object={object} label={label} />
  ) : (
    <Folder {...props} label={label} />
  )
}

const ObjectFolder: React.FC<
  {object: SheetObject; label: string} & Pick<
    React.ComponentProps<typeof Folder>,
    'isOpen' | 'onToggle' | 'children'
  >
> = ({object, label, ...props}) => {
  const [titleRef, titleNode] = useRefAndState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!titleNode) return
    titleElements.set(object, titleNode)
    return () => {
      titleElements.delete(object)
    }
  }, [titleNode, object])

  const isSelected = usePrism(
    () => getOutlineSelection().includes(object),
    [object],
  )
  const typeLabel = useVal(object.template.typeLabelPointer)
  const gsapKind = usePrism(() => {
    if (!isBackstageLiteStudio()) {
      val(gsapStudioRegistryRevisionPointer)
      return gsapKindBadgeForSheetObject(object)
    }
    return null
  }, [object])

  return (
    <>
      {!isDetailsOnly() && <ObjectMenu object={object} target={titleNode} />}
      <Folder
        {...props}
        label={
          isBackstageLiteStudio()
            ? label
            : renderGsapListLabel(gsapKind, label, libraryOfSheetObject(object))
        }
        note={isDetailsOnly() ? undefined : typeLabel}
        isSelected={isSelected && !isDetailsOnly()}
        titleRef={titleRef}
        end={isDetailsOnly() ? undefined : <ObjectMarks object={object} />}
      />
    </>
  )
}

/** The variant that edits to the object go to, of those its sheet can show. */
const editedVariantOf = (object: SheetObject): SequenceVariantId => {
  const {sheet, address} = object
  const active = getStudioActiveSequenceVariant(sheet.address)
  return isObjectOverriddenInVariant(sheet.address, active, address.objectKey)
    ? active
    : DEFAULT_SEQUENCE_VARIANT
}

/** Right-clicking an object's title: the same menu as in the outline. */
const ObjectMenu: React.FC<{
  object: SheetObject
  target: HTMLElement | null
}> = ({object, target}) => {
  const menuItems = usePrism(
    () => getObjectRowMenuItems({object, variant: editedVariantOf(object)}),
    [object],
  )
  const [menu] = useContextMenu(target, {
    menuItems,
    displayName: 'Object',
    disabled: menuItems.length === 0,
  })
  return menu
}

const ObjectMarks: React.FC<{object: SheetObject}> = ({object}) => {
  const sharedWith = usePrism(() => describeSharing(object.template), [object])
  const variant = usePrism(() => editedVariantOf(object), [object])
  const hasDiverged = usePrism(
    () => objectHasDivergedFromSavedState(object),
    [object],
  )
  return (
    <span className={styles.marks}>
      {sharedWith.length > 0 && <RowSharedMark sheets={sharedWith} />}
      {variant !== DEFAULT_SEQUENCE_VARIANT && (
        <RowOverrideDot variant={variant} />
      )}
      {hasDiverged && <RowUnsavedDot title={DIVERGED_FROM_SAVED_STATE_TITLE} />}
    </span>
  )
}

const Tree: React.FC<{
  tree: NamespacedObjects
  path: string[]
  sheet: Sheet
  objectsStartOpen: boolean
}> = ({tree, path, sheet, objectsStartOpen}) => (
  <>
    {sortNamespaceEntries(tree).map(([label, {object, nested}]) => (
      <TreeFolder
        key={object ? uniqueKeyForAnyObject(object) : label}
        label={label}
        path={[...path, label]}
        sheet={sheet}
        object={object}
        nested={nested}
        objectsStartOpen={objectsStartOpen}
      />
    ))}
  </>
)

const VariantSwitch: React.FC<{sheet: Sheet}> = ({sheet}) => {
  const variants = usePrism(() => sheet.template.getSequenceVariants(), [sheet])
  const active = usePrism(
    () => getStudioActiveSequenceVariant(sheet.address),
    [sheet],
  )
  if (variants.length < 2) return null
  const props = {
    'aria-label': 'Variant',
    value: active,
    onChange: (variant: SequenceVariantId) =>
      setStudioActiveSequenceVariant(sheet.address, variant),
  }
  return variants.length > maxVariantsInRow ? (
    <BasicSelect
      {...props}
      options={
        Object.fromEntries(variants.map((v) => [v, v])) as Record<
          SequenceVariantId,
          string
        >
      }
    />
  ) : (
    <SegmentedControl
      {...props}
      size="row"
      options={variants.map((value) => ({value, label: value}))}
    />
  )
}

/** The plus for the objects that the sheet's factories can make. */
const NewObject: React.FC<{sheet: Sheet; factoryNames: readonly string[]}> = ({
  sheet,
  factoryNames,
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const {prompt, menuItems, isOpen} = useNewObject(
    sheet,
    factoryNames,
    buttonRef,
  )
  return (
    <>
      {prompt}
      <NewObjectButton ref={buttonRef} menuItems={menuItems} isOpen={isOpen} />
    </>
  )
}

const SheetProps: React.FC<{object: SheetObject}> = ({object}) => {
  const config = useVal(object.template.configPointer)
  return (
    <IsOwnRowsContext.Provider value={true}>
      <DeterminePropEditorForDetail
        key={uniqueKeyForAnyObject(object)}
        obj={object}
        pointerToProp={object.propsP as Pointer<$FixMe>}
        propConfig={config}
        visualIndentation={1}
        hideRootHeader
      />
    </IsOwnRowsContext.Provider>
  )
}

const SheetContent: React.FC<{sheet: Sheet; objectsStartOpen: boolean}> = ({
  sheet,
  objectsStartOpen,
}) => {
  const query = useDetailFilterQuery()
  const {tree, sheetProps, hasVariants} = usePrism(() => {
    const {objects, sheetProps} = readSheetContent(sheet, query)
    return {
      tree: buildObjectTree(sheet, objects, [], false),
      sheetProps,
      hasVariants: sheet.template.getSequenceVariants().length > 1,
    }
  }, [sheet, query])
  const allFactoryNames = useFactoryNames(sheet)
  const factoryNames = useMemo(
    () => (isDetailsOnly() ? [] : allFactoryNames),
    [allFactoryNames],
  )

  return (
    <>
      {(hasVariants || factoryNames.length > 0) && (
        <div className={styles.sheetRow}>
          <VariantSwitch sheet={sheet} />
          {factoryNames.length > 0 && (
            <NewObject sheet={sheet} factoryNames={factoryNames} />
          )}
        </div>
      )}
      {sheetProps && <SheetProps object={sheetProps} />}
      <Tree
        tree={tree}
        path={[]}
        sheet={sheet}
        objectsStartOpen={objectsStartOpen}
      />
      <DetailsButtons sheet={sheet} />
    </>
  )
}

const GroupFolder: React.FC<{
  of: Project | Sheet
  label: string
  children: React.ReactNode
}> = ({of, label, children}) => {
  const {collapsed, setCollapsed} = useCollapseStateInOutlinePanel(of)
  const isFiltering = useDetailFilterQuery() !== ''
  return (
    <Folder
      label={label}
      isOpen={!collapsed || isFiltering}
      onToggle={(isOpen) => setCollapsed(!isOpen)}
    >
      {children}
    </Folder>
  )
}

/** Every object of every sheet, as folders with their props in them. */
const ObjectFolders: React.FC = () => {
  useRevealSelected()
  const query = useDetailFilterQuery()
  const {projects, objectsStartOpen} = usePrism(
    () => ({
      projects: readListedProjects(),
      objectsStartOpen: readListedObjects().length <= maxOpenAtFirst,
    }),
    [],
  )
  // With a filter, only the sheets that have something to show
  const shown = usePrism(
    () =>
      projects
        .map(({project, sheets}) => ({
          project,
          sheets: sheets.filter((sheet) => {
            const {objects, sheetProps} = readSheetContent(sheet, query)
            return query === '' || objects.length > 0 || sheetProps
          }),
        }))
        .filter(({sheets}) => sheets.length > 0),
    [projects, query],
  )
  if (shown.length === 0) {
    return (
      <p className={styles.note}>
        {query === '' ? 'No objects yet' : 'No matching properties'}
      </p>
    )
  }

  const hasSeveralSheets = projects.some(({sheets}) => sheets.length > 1)

  return (
    <div className={styles.folders}>
      {shown.map(({project, sheets}) => {
        const content = sheets.map((sheet) => {
          const {sheetId} = sheet.address
          const sheetContent = (
            <SheetContent sheet={sheet} objectsStartOpen={objectsStartOpen} />
          )
          return (
            <React.Fragment key={sheetId}>
              {hasSeveralSheets ? (
                <GroupFolder of={sheet} label={sheetId}>
                  {sheetContent}
                </GroupFolder>
              ) : (
                sheetContent
              )}
            </React.Fragment>
          )
        })
        const {projectId} = project.address
        return (
          <React.Fragment key={projectId}>
            {projects.length > 1 ? (
              <GroupFolder of={project} label={projectId}>
                {content}
              </GroupFolder>
            ) : (
              content
            )}
          </React.Fragment>
        )
      })}
    </div>
  )
}

export default ObjectFolders
