/**
 * Clicking a prop in the sequencer brings its row into view in Details. Only
 * for the sequencer to import, as Lite is built without it.
 */
import type {
  PropTypeConfig,
  PropTypeConfig_Compound,
} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {val} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {toggleVersionsPanel} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {outlineSelectedSheetObjects} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/dopeSheetSelectionHighlight'
import {collapsedInObject} from './DeterminePropEditorForDetail/collapsedMap'
import {isVectorProp} from './DeterminePropEditorForDetail/isVectorProp'
import {
  clearDetailFilter,
  getDetailFilterQuery,
  propSubtreeMatches,
} from './detailFilter'
import {MAX_SECTIONS, openSection, scrollToProp} from './shownProps'

/**
 * Selects the object, unless it's one of several that are selected and listed,
 * and shows the prop's row: opens what it's in, clears a filter that hides it,
 * and scrolls to it if it's out of view.
 */
export function showPropInDetails(obj: SheetObject, pathToProp: PathToProp) {
  const listed = outlineSelectedSheetObjects().slice(0, MAX_SECTIONS)
  const inSection = listed.length > 1 && listed.includes(obj)
  if (inSection) toggleVersionsPanel(false)
  else selectSheetObjectInOutline(obj)

  const query = getDetailFilterQuery()
  if (query !== '' && !isShownByFilter(query, obj, pathToProp, inSection)) {
    clearDetailFilter()
  }
  if (inSection) openSection(obj)
  openAncestors(obj, pathToProp)
  scrollToProp(pointerDeep(obj.propsP, pathToProp) as Pointer<{}>)
}

/** The compounds from the object's props to the prop's parent, and the key in each. */
function* ancestorsOf(obj: SheetObject, pathToProp: PathToProp) {
  let config: PropTypeConfig = val(obj.template.configPointer)
  let pointer = obj.propsP as Pointer<$IntentionalAny>
  for (const key of pathToProp) {
    if (config.type !== 'compound') return
    yield {
      config: config as PropTypeConfig_Compound<$IntentionalAny>,
      pointer,
      key: String(key),
      sub: config.props[key] as PropTypeConfig,
      group: config.groups?.find(({props}) => props.includes(String(key))),
    }
    config = config.props[key]
    pointer = pointer[key]
  }
}

function openAncestors(obj: SheetObject, pathToProp: PathToProp) {
  let isRoot = true
  for (const {config, pointer, group} of ancestorsOf(obj, pathToProp)) {
    // A vector has its fields on its own row
    if (!isRoot && !isVectorProp(config)) {
      collapsedInObject.ofCompound(pointer, false).set(false)
    }
    if (group) collapsedInObject.ofGroup(pointer, group).set(false)
    isRoot = false
  }
}

/** Whether the rows of `DetailCompoundPropEditor` include it. */
function isShownByFilter(
  query: string,
  obj: SheetObject,
  pathToProp: PathToProp,
  inSection: boolean,
): boolean {
  if (inSection && matchesOutlineQuery(query, obj.address.objectKey)) {
    return true
  }
  const steps = [...ancestorsOf(obj, pathToProp)]
  return steps.some(({key, sub, group}, i) =>
    i === steps.length - 1
      ? propSubtreeMatches(query, key, sub) ||
        (group && matchesOutlineQuery(query, group.label))
      : matchesOutlineQuery(query, sub.label ?? key) ||
        (group && matchesOutlineQuery(query, group.label)),
  )
}
