import {
  detailPanelId,
  outlinePanelId,
  sequencerPanelId,
  showTab,
} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SheetAhistoricState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  isBackstageLiteStudio,
  isBackstageLiteStudioLocked,
} from '@unseenco/backstage/studio/utils/backstageLiteMode'
// stateEditors mutates core historic sheet state, so it needs these runtime helpers.
import {
  DEFAULT_SEQUENCE_VARIANT,
  copyObjectSequenceTracksToVariantInSheet,
  ensureVariantStaticOverridesByObjectInSheet,
  migrateSheetSequenceState,
  unblockInheritedSequencePropOnVariantInSheet,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {Drafts} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import type {
  ProjectAddress,
  PropAddress,
  SheetAddress,
  SheetObjectAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import {commonRootOfPathsToProps} from '@unseenco/backstage-shared/utils/addresses'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import type {
  ObjectAddressKey,
  UIPanelId,
} from '@unseenco/backstage-shared/utils/ids'
import {writeObjectInSheetState} from '@unseenco/backstage-shared/utils/objectInSheetState'
import type {ObjectInSheetState} from '@unseenco/backstage-shared/utils/objectInSheetState'
import removePathFromObject from '@unseenco/backstage-shared/utils/removePathFromObject'
import type {
  SerializableMap,
  SerializablePrimitive,
} from '@unseenco/backstage-shared/utils/types'
import cloneDeep from 'lodash-es/cloneDeep'
import set from 'lodash-es/set'
import type {
  KeyframeWithPathToPropFromCommonRoot,
  OutlineSelectable,
  OutlineSelectionState,
  PanelPosition,
  StudioAhistoricState,
  StudioEphemeralState,
  UserSettingValue,
} from './types'
import * as sequenceEditors from './sequenceEditors/sequence'
import * as sequenceEditorPanelEditors from './sequenceEditors/sequenceEditorPanel'
import * as sequenceViewEditors from './sequenceEditors/sequenceView'
import type {DockedLayoutSizes} from './types/historic'
import {uniq} from 'lodash-es'
import {
  isProject,
  isSheet,
  isSheetObject,
  isSheetObjectTemplate,
  isSheetTemplate,
} from '@unseenco/backstage-shared/instanceTypes'
import type SheetTemplate from '@unseenco/backstage/sheets/SheetTemplate'
import type SheetObjectTemplate from '@unseenco/backstage/sheetObjects/SheetObjectTemplate'
import {setUserOutlineCollapsed} from '@unseenco/backstage-shared/utils/outlineNamespaces'

export function effectiveSequenceVariantForObjectKey(
  objectKey: ObjectAddressKey,
  sequenceVariant: SequenceVariantId = DEFAULT_SEQUENCE_VARIANT,
): SequenceVariantId {
  return isSheetPropsObjectKey(objectKey)
    ? DEFAULT_SEQUENCE_VARIANT
    : sequenceVariant
}

export const setDrafts__onlyMeantToBeCalledByTransaction = (
  drafts: undefined | Drafts,
): typeof stateEditors => {
  currentDrafts = drafts
  return stateEditors
}

let currentDrafts: undefined | Drafts

const drafts = (): Drafts => {
  if (currentDrafts === undefined) {
    throw new Error(
      `Calling stateEditors outside of a transaction is not allowed.`,
    )
  }

  return currentDrafts
}

export namespace stateEditors {
  export namespace studio {
    export namespace historic {
      export namespace panelPositions {
        export function setPanelPosition(p: {
          panelId: UIPanelId
          position: PanelPosition
        }) {
          const h = drafts().historic
          h.panelPositions ??= {}
          h.panelPositions[p.panelId] = p.position
        }
      }
      export namespace dockedLayout {
        export function setSize(p: {
          key: keyof DockedLayoutSizes
          value: number
        }) {
          const h = drafts().historic
          h.dockedLayout ??= {}
          h.dockedLayout[p.key] = p.value
        }
      }
      export namespace panels {
        export function _ensure() {
          drafts().historic.panels ??= {}
          return drafts().historic.panels!
        }

        export namespace outline {
          export function _ensure() {
            const panels = stateEditors.studio.historic.panels._ensure()
            panels.outlinePanel ??= {}
            return panels.outlinePanel!
          }
          export namespace selection {
            export function set(
              selection: (
                OutlineSelectable | SheetTemplate | SheetObjectTemplate
              )[],
            ) {
              const newSelectionState: OutlineSelectionState[] = []

              for (const item of uniq(selection)) {
                if (isProject(item)) {
                  newSelectionState.push({type: 'Project', ...item.address})
                } else if (isSheet(item)) {
                  newSelectionState.push({
                    type: 'Sheet',
                    ...item.template.address,
                  })
                } else if (isSheetTemplate(item)) {
                  newSelectionState.push({type: 'Sheet', ...item.address})
                } else if (isSheetObject(item)) {
                  newSelectionState.push({
                    type: 'SheetObject',
                    ...item.template.address,
                  })
                } else if (isSheetObjectTemplate(item)) {
                  newSelectionState.push({type: 'SheetObject', ...item.address})
                }
              }
              outline._ensure().selection = newSelectionState
            }

            /** For objects that aren't on the page yet. */
            export function setObjectsByAddress(
              addresses: WithoutSheetInstance<SheetObjectAddress>[],
            ) {
              outline._ensure().selection = addresses.map((address) => ({
                type: 'SheetObject',
                ...address,
              }))
            }

            export function removeObject(
              p: WithoutSheetInstance<SheetObjectAddress>,
            ) {
              const {selection} = outline._ensure()
              outline._ensure().selection = selection?.filter(
                (s) =>
                  !(
                    s.type === 'SheetObject' &&
                    s.projectId === p.projectId &&
                    s.sheetId === p.sheetId &&
                    s.objectKey === p.objectKey
                  ),
              )
            }

            export function unset() {
              outline._ensure().selection = []
            }
          }
        }

        export namespace sequenceEditor {
          export function _ensure() {
            const panels = stateEditors.studio.historic.panels._ensure()
            panels.sequenceEditor ??= {}
            return panels.sequenceEditor!
          }
          export function setLeftWidth(p: {width: number}) {
            _ensure().leftWidth = p.width
          }
          export function setEasingCanvasHeight(p: {height: number}) {
            _ensure().easingCanvasHeight = p.height
          }
          export namespace graphEditor {
            function _ensure() {
              const s = sequenceEditor._ensure()
              s.graphEditor ??= {height: 0.5, isOpen: false}
              return s.graphEditor!
            }
            export function setIsOpen(p: {isOpen: boolean}) {
              _ensure().isOpen = p.isOpen
            }
          }
        }
      }
      export namespace projects {
        export namespace stateByProjectId {
          export function _ensure(p: ProjectAddress) {
            const s = drafts().historic
            if (!s.projects.stateByProjectId[p.projectId]) {
              s.projects.stateByProjectId[p.projectId] = {
                stateBySheetId: {},
              }
            }

            return s.projects.stateByProjectId[p.projectId]!
          }

          export namespace stateBySheetId {
            export function _ensure(p: WithoutSheetInstance<SheetAddress>) {
              const projectState =
                stateEditors.studio.historic.projects.stateByProjectId._ensure(
                  p,
                )
              if (!projectState.stateBySheetId[p.sheetId]) {
                projectState.stateBySheetId[p.sheetId] = {
                  sequenceEditor: {
                    selectedPropsByObject: {},
                  },
                }
              }

              return projectState.stateBySheetId[p.sheetId]!
            }

            export function setActiveSequenceVariant(
              p: WithoutSheetInstance<SheetAddress> & {
                variant: SequenceVariantId
              },
            ) {
              stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId._ensure(
                p,
              ).activeSequenceVariant = p.variant
            }

            export function addVariantObjectOverride(
              p: WithoutSheetInstance<SheetAddress> & {
                variant: SequenceVariantId
                objectKey: ObjectAddressKey
              },
            ) {
              if (isSheetPropsObjectKey(p.objectKey)) {
                return
              }
              const coreSheetState =
                stateEditors.coreByProject.historic.sheetsById._ensure(p)
              coreSheetState.variantObjectOverrides ??= {}
              coreSheetState.variantObjectOverrides[p.variant] ??= []
              const list = coreSheetState.variantObjectOverrides[p.variant]!
              if (!list.includes(p.objectKey)) {
                list.push(p.objectKey)
              }

              stateEditors.coreByProject.historic.sheetsById.copyObjectSequenceTracksToVariant(
                {
                  projectId: p.projectId,
                  sheetId: p.sheetId,
                  objectKey: p.objectKey,
                  sequenceVariant: p.variant,
                },
              )
            }

            export function removeVariantObjectOverride(
              p: WithoutSheetInstance<SheetAddress> & {
                variant: SequenceVariantId
                objectKey: ObjectAddressKey
              },
            ) {
              const coreSheetState =
                stateEditors.coreByProject.historic.sheetsById._ensure(p)
              const list = coreSheetState.variantObjectOverrides?.[p.variant]
              if (!list) return

              coreSheetState.variantObjectOverrides![p.variant] = list.filter(
                (key) => key !== p.objectKey,
              )

              stateEditors.coreByProject.historic.sheetsById.clearObjectVariantState(
                {
                  projectId: p.projectId,
                  sheetId: p.sheetId,
                  objectKey: p.objectKey,
                  sequenceVariant: p.variant,
                },
              )

              delete stateBySheetId._ensure(p).sequenceEditor
                .selectedPropsByObject[p.objectKey]
            }

            /** Not in Lite. */
            export const sequenceEditor = isBackstageLiteStudioLocked()
              ? (undefined as never)
              : sequenceEditorPanelEditors
          }
        }
      }
    }
    export namespace ephemeral {
      export function setShowOutline(
        showOutline: StudioEphemeralState['showOutline'],
      ) {
        drafts().ephemeral.showOutline = showOutline
      }
      export namespace projects {
        export namespace stateByProjectId {
          export function _ensure(p: ProjectAddress) {
            const s = drafts().ephemeral
            if (!s.projects.stateByProjectId[p.projectId]) {
              s.projects.stateByProjectId[p.projectId] = {
                stateBySheetId: {},
              }
            }

            return s.projects.stateByProjectId[p.projectId]!
          }

          export namespace stateBySheetId {
            export function _ensure(p: WithoutSheetInstance<SheetAddress>) {
              const projectState =
                stateEditors.studio.ephemeral.projects.stateByProjectId._ensure(
                  p,
                )
              if (!projectState.stateBySheetId[p.sheetId]) {
                projectState.stateBySheetId[p.sheetId] = {
                  stateByObjectKey: {},
                }
              }

              return projectState.stateBySheetId[p.sheetId]!
            }

            export namespace stateByObjectKey {
              export function _ensure(
                p: WithoutSheetInstance<SheetObjectAddress>,
              ) {
                const s =
                  stateEditors.studio.ephemeral.projects.stateByProjectId.stateBySheetId._ensure(
                    p,
                  ).stateByObjectKey
                s[p.objectKey] ??= {}
                return s[p.objectKey]!
              }
              export namespace propsBeingScrubbed {
                export function _ensure(
                  p: WithoutSheetInstance<SheetObjectAddress>,
                ) {
                  const s =
                    stateEditors.studio.ephemeral.projects.stateByProjectId.stateBySheetId.stateByObjectKey._ensure(
                      p,
                    )

                  s.valuesBeingScrubbed ??= {}
                  return s.valuesBeingScrubbed!
                }
                export function flag(p: WithoutSheetInstance<PropAddress>) {
                  set(_ensure(p), p.pathToProp, true)
                }
              }
            }
          }
        }
      }
    }
    export namespace ahistoric {
      export function setDockedMode(dockedMode: boolean) {
        drafts().ahistoric.dockedMode = dockedMode
      }
      export function setPinOutline(
        pinOutline: StudioAhistoricState['pinOutline'],
      ) {
        drafts().ahistoric.pinOutline = pinOutline
        if (pinOutline !== false) showTab(drafts().ahistoric, outlinePanelId)
      }
      export function setOutlineSearchQuery(query: string | undefined) {
        drafts().ahistoric.outlineSearchQuery = query || undefined
      }
      export function setPinDetails(
        pinDetails: StudioAhistoricState['pinDetails'],
      ) {
        drafts().ahistoric.pinDetails = pinDetails
        if (pinDetails !== false) showTab(drafts().ahistoric, detailPanelId)
      }
      export function setSinglePane(
        changes: Partial<NonNullable<StudioAhistoricState['singlePane']>>,
      ) {
        Object.assign((drafts().ahistoric.singlePane ??= {}), changes)
      }
      export function setPinNotifications(
        pinNotifications: StudioAhistoricState['pinNotifications'],
      ) {
        drafts().ahistoric.pinNotifications = pinNotifications
      }
      /** `undefined` goes back to the default. */
      export function setUserSetting(p: {
        id: string
        value: UserSettingValue | undefined
      }) {
        const settings = (drafts().ahistoric.userSettings ??= {})
        if (p.value === undefined) delete settings[p.id]
        else settings[p.id] = p.value
      }
      export function setPinSequenceEditor(
        pinSequenceEditor: StudioAhistoricState['pinSequenceEditor'],
      ) {
        if (isBackstageLiteStudio()) {
          drafts().ahistoric.pinSequenceEditor = false
          return
        }
        drafts().ahistoric.pinSequenceEditor = pinSequenceEditor
        if (pinSequenceEditor !== false) {
          showTab(drafts().ahistoric, sequencerPanelId)
        }
      }
      export function setVisibilityState(
        visibilityState: StudioAhistoricState['visibilityState'],
      ) {
        drafts().ahistoric.visibilityState = visibilityState
      }
      export function setClipboardKeyframes(
        keyframes: KeyframeWithPathToPropFromCommonRoot[],
      ) {
        const commonPath = commonRootOfPathsToProps(
          keyframes.map((kf) => kf.pathToProp),
        )

        const keyframesWithCommonRootPath = keyframes.map(
          ({keyframe, pathToProp}) => ({
            keyframe,
            pathToProp: pathToProp.slice(commonPath.length),
          }),
        )

        // save selection
        const draft = drafts()
        if (draft.ahistoric.clipboard) {
          draft.ahistoric.clipboard.keyframesWithRelativePaths =
            keyframesWithCommonRootPath
        } else {
          draft.ahistoric.clipboard = {
            keyframesWithRelativePaths: keyframesWithCommonRootPath,
          }
        }
      }

      export namespace projects {
        export namespace stateByProjectId {
          export function _ensure(p: ProjectAddress) {
            const s = drafts().ahistoric
            if (!s.projects.stateByProjectId[p.projectId]) {
              s.projects.stateByProjectId[p.projectId] = {
                stateBySheetId: {},
              }
            }

            return s.projects.stateByProjectId[p.projectId]!
          }

          export namespace collapsedItemsInOutline {
            export function _ensure(p: ProjectAddress) {
              const projectState =
                stateEditors.studio.ahistoric.projects.stateByProjectId._ensure(
                  p,
                )
              if (!projectState.collapsedItemsInOutline) {
                projectState.collapsedItemsInOutline = {}
              }
              return projectState.collapsedItemsInOutline!
            }
            export function set(
              p: ProjectAddress & {isCollapsed: boolean; itemKey: string},
            ) {
              const collapsedItemsInOutline =
                stateEditors.studio.ahistoric.projects.stateByProjectId.collapsedItemsInOutline._ensure(
                  p,
                )

              setUserOutlineCollapsed(
                collapsedItemsInOutline,
                p.itemKey,
                p.isCollapsed,
              )
            }
          }

          export namespace stateBySheetId {
            export function _ensure(p: WithoutSheetInstance<SheetAddress>) {
              const projectState =
                stateEditors.studio.ahistoric.projects.stateByProjectId._ensure(
                  p,
                )
              if (!projectState.stateBySheetId[p.sheetId]) {
                projectState.stateBySheetId[p.sheetId] = {}
              }

              return projectState.stateBySheetId[p.sheetId]!
            }

            /** Not in Lite. */
            export const sequence = isBackstageLiteStudioLocked()
              ? (undefined as never)
              : sequenceViewEditors
          }
        }
      }
    }
  }
  export namespace coreByProject {
    export namespace historic {
      export namespace revisionHistory {
        export function add(p: ProjectAddress & {revision: string}) {
          const revisionHistory =
            drafts().historic.coreByProject[p.projectId].revisionHistory

          const maxNumOfRevisionsToKeep = 50
          revisionHistory.unshift(p.revision)
          if (revisionHistory.length > maxNumOfRevisionsToKeep) {
            revisionHistory.length = maxNumOfRevisionsToKeep
          }
        }
      }
      export namespace sheetsById {
        export function _ensure(
          p: WithoutSheetInstance<SheetAddress>,
        ): SheetState_Historic {
          const sheetsById =
            drafts().historic.coreByProject[p.projectId].sheetsById

          if (!sheetsById[p.sheetId]) {
            sheetsById[p.sheetId] = {staticOverrides: {byObject: {}}}
          }
          return sheetsById[p.sheetId]!
        }

        export function forgetObject(
          p: WithoutSheetInstance<SheetObjectAddress>,
        ) {
          const sheetState =
            drafts().historic.coreByProject[p.projectId].sheetsById[p.sheetId]
          if (!sheetState) return
          delete sheetState.staticOverrides.byObject[p.objectKey]

          if (sheetState.staticOverridesByVariant) {
            for (const variantOverrides of Object.values(
              sheetState.staticOverridesByVariant,
            )) {
              delete variantOverrides?.byObject[p.objectKey]
            }
          }

          migrateSheetSequenceState(sheetState)
          if (sheetState.sequencesById) {
            for (const sequence of Object.values(sheetState.sequencesById)) {
              if (!sequence) continue
              delete sequence.tracksByObject[p.objectKey]
            }
          }
          if (sheetState.sequence) {
            delete sheetState.sequence.tracksByObject[p.objectKey]
          }

          if (sheetState.variantObjectOverrides) {
            for (const variantId of Object.keys(
              sheetState.variantObjectOverrides,
            )) {
              const list = sheetState.variantObjectOverrides[variantId]
              if (!list) continue
              sheetState.variantObjectOverrides[variantId] = list.filter(
                (key) => key !== p.objectKey,
              )
            }
          }
        }

        /**
         * Makes the sheet hold exactly `object` under this key; `undefined`
         * deletes the object, and takes it off the list of created objects.
         */
        export function replaceObject(
          p: WithoutSheetInstance<SheetObjectAddress> & {
            object: ObjectInSheetState | undefined
          },
        ) {
          writeObjectInSheetState(sheetsById._ensure(p), p.objectKey, p.object)
        }

        export function clearObjectVariantState(
          p: WithoutSheetInstance<SheetObjectAddress> & {
            sequenceVariant: SequenceVariantId
          },
        ) {
          if (p.sequenceVariant === DEFAULT_SEQUENCE_VARIANT) return

          const sheetState =
            drafts().historic.coreByProject[p.projectId].sheetsById[p.sheetId]
          if (!sheetState) return

          delete sheetState.staticOverridesByVariant?.[p.sequenceVariant]
            ?.byObject[p.objectKey]

          migrateSheetSequenceState(sheetState)
          const sequenceState = sheetState.sequencesById?.[p.sequenceVariant]
          if (sequenceState) {
            delete sequenceState.tracksByObject[p.objectKey]
          }
        }

        export function copyObjectSequenceTracksToVariant(
          p: WithoutSheetInstance<SheetObjectAddress> & {
            sequenceVariant: SequenceVariantId
          },
        ) {
          const sheetState =
            drafts().historic.coreByProject[p.projectId].sheetsById[p.sheetId]
          if (!sheetState) return

          copyObjectSequenceTracksToVariantInSheet(
            sheetState,
            p.objectKey,
            p.sequenceVariant,
          )
        }

        export function forgetSheet(p: WithoutSheetInstance<SheetAddress>) {
          const sheetState =
            drafts().historic.coreByProject[p.projectId].sheetsById[p.sheetId]
          if (sheetState) {
            delete drafts().historic.coreByProject[p.projectId].sheetsById[
              p.sheetId
            ]
          }
        }

        /** Not in Lite, which never touches what is saved for a sequence. */
        export const sequence = isBackstageLiteStudioLocked()
          ? (undefined as never)
          : sequenceEditors

        export namespace staticOverrides {
          export namespace byObject {
            function _ensure(
              p: WithoutSheetInstance<SheetObjectAddress> & {
                sequenceVariant?: SequenceVariantId
              },
            ) {
              const sheetState =
                stateEditors.coreByProject.historic.sheetsById._ensure(p)
              const variantId = effectiveSequenceVariantForObjectKey(
                p.objectKey,
                p.sequenceVariant,
              )
              const byObject = ensureVariantStaticOverridesByObjectInSheet(
                sheetState,
                variantId,
              )
              byObject[p.objectKey] ??= {}
              return byObject[p.objectKey]!
            }

            export function setValueOfCompoundProp(
              p: WithoutSheetInstance<PropAddress> & {
                value: SerializableMap
                sequenceVariant?: SequenceVariantId
              },
            ) {
              const existingOverrides = _ensure(p)
              set(existingOverrides, p.pathToProp, p.value)
            }

            export function setValueOfPrimitiveProp(
              p: WithoutSheetInstance<PropAddress> & {
                value: SerializablePrimitive
                sequenceVariant?: SequenceVariantId
              },
            ) {
              const existingOverrides = _ensure(p)
              set(existingOverrides, p.pathToProp, p.value)
            }

            export function unsetValueOfPrimitiveProp(
              p: WithoutSheetInstance<PropAddress> & {
                sequenceVariant?: SequenceVariantId
              },
            ) {
              const sheetState =
                stateEditors.coreByProject.historic.sheetsById._ensure(p)
              const variantId = p.sequenceVariant ?? DEFAULT_SEQUENCE_VARIANT

              if (!isBackstageLiteStudio()) {
                unblockInheritedSequencePropOnVariantInSheet(
                  sheetState,
                  variantId,
                  p.objectKey,
                  encodePathToProp(p.pathToProp),
                )
              }

              const byObject = ensureVariantStaticOverridesByObjectInSheet(
                sheetState,
                variantId,
              )
              const existingStaticOverrides = byObject[p.objectKey]

              if (!existingStaticOverrides) return

              removePathFromObject(existingStaticOverrides, p.pathToProp)

              if (Object.keys(existingStaticOverrides).length === 0) {
                delete byObject[p.objectKey]
              }
            }
          }
        }
      }
    }

    export namespace ahistoric {
      export namespace sheetsById {
        export function _ensure(
          p: WithoutSheetInstance<SheetAddress>,
        ): SheetAhistoricState {
          const projectAhistoric = drafts().ahistoric.coreByProject[p.projectId]
          projectAhistoric.sheetsById ??= {}
          const sheetsById = projectAhistoric.sheetsById
          if (!sheetsById[p.sheetId]) {
            sheetsById[p.sheetId] = {staticOverrides: {byObject: {}}}
          }
          return sheetsById[p.sheetId]!
        }

        /** Replaces the values of an object's transient props. */
        export function replaceObjectValues(
          p: WithoutSheetInstance<SheetObjectAddress> & {
            values: SerializableMap | undefined
          },
        ) {
          const {byObject} = sheetsById._ensure(p).staticOverrides
          if (p.values) byObject[p.objectKey] = cloneDeep(p.values)
          else delete byObject[p.objectKey]
        }

        export namespace staticOverrides {
          export namespace byObject {
            function _ensure(p: WithoutSheetInstance<SheetObjectAddress>) {
              const byObject =
                stateEditors.coreByProject.ahistoric.sheetsById._ensure(p)
                  .staticOverrides.byObject
              byObject[p.objectKey] ??= {}
              return byObject[p.objectKey]!
            }

            export function setValueOfPrimitiveProp(
              p: WithoutSheetInstance<PropAddress> & {
                value: SerializablePrimitive
              },
            ) {
              const existingOverrides = _ensure(p)
              set(existingOverrides, p.pathToProp, p.value)
            }

            export function unsetValueOfPrimitiveProp(
              p: WithoutSheetInstance<PropAddress>,
            ) {
              const existingOverrides =
                stateEditors.coreByProject.ahistoric.sheetsById._ensure(p)
                  .staticOverrides.byObject[p.objectKey]
              if (!existingOverrides) return
              removePathFromObject(existingOverrides, p.pathToProp)

              const byObject =
                stateEditors.coreByProject.ahistoric.sheetsById._ensure(p)
                  .staticOverrides.byObject
              if (Object.keys(existingOverrides).length === 0) {
                delete byObject[p.objectKey]
              }
            }
          }
        }
      }
    }
  }
}

export type IStateEditors = typeof stateEditors
