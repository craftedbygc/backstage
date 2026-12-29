import type {
  Asset,
  File as FileAsset,
} from '@unseenco/backstage-shared/utils/assets'
import type {IEditingTools} from '@unseenco/backstage/studio/propEditors/utils/IEditingTools'

/**
 * Stores a file and sets an image or file prop to it, as one undo step.
 *
 * The prop is empty in the meantime. That frees the name of the file it had, so
 * a newer version of the same file can take its place, and tells the page about
 * it even though the id is the same.
 */
export async function uploadAsset(
  tools: IEditingTools<any>,
  type: (Asset | FileAsset)['type'],
  file: File,
  mixed: boolean = false,
): Promise<void> {
  // Mixed ones have no single value to take away
  if (!mixed) tools.temporarilySetValue({type, id: undefined})
  let id: string | null = null
  try {
    id = await tools.createAsset(file)
  } finally {
    if (id) tools.permanentlySetValue({type, id})
    else if (!mixed) tools.discardTemporaryValue()
  }
}
