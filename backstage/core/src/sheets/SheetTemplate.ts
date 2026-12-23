import type Project from '@unseenco/backstage/projects/Project'
import SheetObjectTemplate from '@unseenco/backstage/sheetObjects/SheetObjectTemplate'
import type {
  SheetAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import {Atom, val} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import Sheet from './Sheet'
import type {ObjectNativeObject} from './Sheet'
import type {
  SheetObjectActionsConfig,
  SheetObjectPropTypeConfig,
} from './BackstageSheet'
import type {
  ObjectAddressKey,
  SheetId,
  SheetInstanceId,
} from '@unseenco/backstage-shared/utils/ids'
import type {StrictRecord} from '@unseenco/backstage-shared/utils/types'
import type {OutlineNamespaceConfig} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {
  DEFAULT_SEQUENCE_VARIANT,
  validateSequenceVariantsOrThrow,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {
  TransientPropPath,
  StaticPropPath,
} from '@unseenco/backstage-shared/utils/transientPropPaths'

type SheetTemplateObjectTemplateMap = StrictRecord<
  ObjectAddressKey,
  SheetObjectTemplate
>

export default class SheetTemplate {
  readonly type: 'Backstage_SheetTemplate' = 'Backstage_SheetTemplate'
  readonly address: WithoutSheetInstance<SheetAddress>
  private _instances = new Atom<Record<SheetInstanceId, Sheet>>({})
  readonly instancesP: Pointer<Record<SheetInstanceId, Sheet>> =
    this._instances.pointer

  private _objectTemplates = new Atom<SheetTemplateObjectTemplateMap>({})
  readonly objectTemplatesP = this._objectTemplates.pointer

  private readonly _pendingOutlineNamespaces: StrictRecord<
    string,
    OutlineNamespaceConfig
  > = {}

  private readonly _sequenceVariants = new Atom<SequenceVariantId[]>([
    DEFAULT_SEQUENCE_VARIANT,
  ])
  private readonly _visibleInOutline = new Atom(true)
  readonly visibleInOutlineP: Pointer<boolean> = this._visibleInOutline.pointer

  constructor(
    readonly project: Project,
    sheetId: SheetId,
  ) {
    this.address = {...project.address, sheetId}
  }

  getInstance(instanceId: SheetInstanceId): Sheet {
    let inst = this._instances.get()[instanceId]

    if (!inst) {
      inst = new Sheet(this, instanceId)
      this._instances.setByPointer((p) => p[instanceId], inst)
    }

    return inst
  }

  getInstances(): Sheet[] {
    return Object.values(this._instances.get()).filter(
      (inst): inst is Sheet => !!inst,
    )
  }

  hasInstance(instanceId: SheetInstanceId): boolean {
    return !!this._instances.get()[instanceId]
  }

  removeInstance(instanceId: SheetInstanceId): void {
    this._instances.reduce((state) => {
      const next = {...state}
      delete next[instanceId]
      return next
    })
  }

  getObjectTemplate(
    objectKey: ObjectAddressKey,
    nativeObject: ObjectNativeObject,
    config: SheetObjectPropTypeConfig,
    actions: SheetObjectActionsConfig,
    transient?: readonly TransientPropPath[],
    staticPropPaths?: readonly StaticPropPath[],
  ): SheetObjectTemplate {
    let template = this._objectTemplates.get()[objectKey]

    if (!template) {
      template = new SheetObjectTemplate(
        this,
        objectKey,
        nativeObject,
        config,
        actions,
        transient,
        staticPropPaths,
      )
      this._objectTemplates.setByPointer((p) => p[objectKey], template)
    } else {
      if (transient !== undefined) {
        template.setTransientPropPaths(transient, config)
      }
      if (staticPropPaths !== undefined) {
        template.setStaticPropPaths(staticPropPaths, config)
      }
    }

    return template
  }

  /** Drops an object's template once no instance of the sheet has the object. */
  dropUnusedObjectTemplate(objectKey: ObjectAddressKey): void {
    if (this.getInstances().some((sheet) => sheet.getObject(objectKey))) return
    this._objectTemplates.reduce((state) => {
      const next = {...state}
      delete next[objectKey]
      return next
    })
  }

  setOutlineNamespaceConfig(
    namespacePathKey: string,
    config: OutlineNamespaceConfig,
  ) {
    this._pendingOutlineNamespaces[namespacePathKey] = {
      ...this._pendingOutlineNamespaces[namespacePathKey],
      ...config,
    }
    this.project._commitOutlineNamespaceConfig(
      this.address.sheetId,
      namespacePathKey,
      config,
    )
  }

  getPendingOutlineNamespaces(): StrictRecord<string, OutlineNamespaceConfig> {
    return this._pendingOutlineNamespaces
  }

  /** Reactive: a prism that calls this follows later declarations. */
  getSequenceVariants(): SequenceVariantId[] {
    return val(this._sequenceVariants.pointer)
  }

  declareSequenceVariants(variants: SequenceVariantId[]): void {
    this._sequenceVariants.set(
      validateSequenceVariantsOrThrow(
        variants,
        'sheet.declareSequenceVariants',
      ),
    )
  }

  setVisibleInOutline(visible: boolean): void {
    this._visibleInOutline.set(visible)
  }

  isVisibleInOutline(): boolean {
    return this._visibleInOutline.get()
  }
}
