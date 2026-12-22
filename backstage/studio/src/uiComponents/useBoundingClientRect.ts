import {useLayoutEffect, useState} from 'react'
import {getStudioRect} from '@unseenco/backstage/studio/styles/studioScale'

/** The node's rect when it mounted, in Studio px (see `studioScale.ts`). */
export default function useBoundingClientRect(
  node: Element | null | undefined,
): null | DOMRect {
  const [bounds, set] = useState<null | DOMRect>(null)

  useLayoutEffect(() => {
    if (node) {
      set(getStudioRect(node))
    }

    return () => {
      set(null)
    }
  }, [node])

  return bounds
}
