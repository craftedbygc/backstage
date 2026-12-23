import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {
  SequenceEditorTree_AllRowTypes,
  SequenceEditorTree_SequenceClip,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {useVerticalScrollContainerReveal} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/VerticalScrollContainer'
import {
  clipRevealed,
  isClipToBeRevealed,
} from '@unseenco/backstage/studio/sequenceClips/openClip'
import type React from 'react'
import {useEffect} from 'react'

function findUnfoldedClip(
  leaf: SequenceEditorTree_AllRowTypes,
): SequenceEditorTree_SequenceClip | undefined {
  if (leaf.type === 'sequenceClip') return leaf.isCollapsed ? undefined : leaf
  if (!('children' in leaf)) return undefined
  for (const child of leaf.children) {
    const found = findUnfoldedClip(child)
    if (found) return found
  }
  return undefined
}

/** Scrolls to a clip that was gone to from elsewhere in Studio. */
const RevealOpenClip: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  const reveal = useVerticalScrollContainerReveal()
  const row = usePrism(() => {
    if (!isClipToBeRevealed()) return undefined
    const {top, heightIncludingChildren: height} =
      findUnfoldedClip(val(layoutP.tree)) ?? {}
    return prism.memo(
      'row',
      () =>
        top === undefined || height === undefined ? undefined : {top, height},
      [top, height],
    )
  }, [layoutP])
  useEffect(() => {
    if (!row) return
    reveal(row.top, row.height)
    clipRevealed()
  }, [row, reveal])
  return null
}

export default RevealOpenClip
