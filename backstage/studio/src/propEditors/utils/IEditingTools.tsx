import type {Asset, File} from '@unseenco/backstage-shared/utils/assets'

export interface IEditingTools<T> {
  temporarilySetValue(v: T): void
  discardTemporaryValue(): void
  permanentlySetValue(v: T): void

  /**
   * Only for several objects at once: change each one's value from what it was
   * when the edit started.
   */
  temporarilyChangeEach?(change: (v: T) => T): void
  permanentlyChangeEach?(change: (v: T) => T): void

  getAssetUrl(asset: Asset | File): string | undefined
  createAsset(asset: Blob): Promise<string | null>
}
